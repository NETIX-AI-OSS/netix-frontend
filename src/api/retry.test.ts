// @vitest-environment node
import Axios, { type AxiosAdapter, type AxiosError, type AxiosResponse } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  attachRetryInterceptor,
  computeBackoffDelayMs,
  isIdempotentMethod,
  isRetryableAxiosError,
  MAX_RETRIES,
  type ScheduleRetry,
} from './retry'

type Attempt = { status?: number; headers?: Record<string, string>; error?: unknown }

/** Hand-rolled adapter: one entry per attempt, so retries are observable without a network mock. */
function adapterFor(attempts: Attempt[]) {
  let call = 0
  const adapter: AxiosAdapter = (config) => {
    const attempt = attempts[Math.min(call, attempts.length - 1)]
    call += 1
    if (attempt?.error) return Promise.reject(attempt.error)
    const status = attempt?.status ?? 200
    const response = {
      status,
      statusText: '',
      data: { call },
      headers: attempt?.headers ?? {},
      config,
    } as AxiosResponse
    if (status < 400) return Promise.resolve(response)
    const error = new Error(`Request failed with status code ${status}`) as AxiosError
    error.isAxiosError = true
    error.config = config
    error.response = response
    return Promise.reject(error)
  }
  return { adapter, calls: () => call }
}

function clientFor(
  attempts: Attempt[],
  scheduleRetry: ScheduleRetry,
  maxRetries?: number,
  retryServerErrors?: boolean,
) {
  const { adapter, calls } = adapterFor(attempts)
  const instance = Axios.create({ adapter })
  attachRetryInterceptor(instance, { scheduleRetry, maxRetries, retryServerErrors })
  return { instance, calls }
}

const immediate: ScheduleRetry = (callback) => {
  callback()
}

function recordingScheduler() {
  const delays: number[] = []
  const schedule: ScheduleRetry = (callback, delayMs) => {
    delays.push(delayMs)
    callback()
  }
  return { delays, schedule }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('retry predicates', () => {
  it('treats missing, get, head and options as idempotent', () => {
    expect(isIdempotentMethod({})).toBe(true)
    expect(isIdempotentMethod({ method: 'HEAD' })).toBe(true)
    expect(isIdempotentMethod({ method: 'options' })).toBe(true)
    expect(isIdempotentMethod({ method: 'post' })).toBe(false)
  })

  it('retries network failures, 408 and 429; 5xx only when opted in', () => {
    const withStatus = (status: number) => ({ response: { status } }) as AxiosError

    expect(isRetryableAxiosError({} as AxiosError)).toBe(true)
    expect(isRetryableAxiosError(withStatus(500))).toBe(false)
    expect(isRetryableAxiosError(withStatus(500), true)).toBe(true)
    expect(isRetryableAxiosError(withStatus(408))).toBe(true)
    expect(isRetryableAxiosError(withStatus(429))).toBe(true)
    expect(isRetryableAxiosError(withStatus(400))).toBe(false)
  })
})

describe('computeBackoffDelayMs', () => {
  it.each([
    [0, 300, 450],
    [1, 600, 900],
    [20, 3000, 4500],
  ])('grows exponentially with equal jitter for attempt %i (%i..%ims)', (attempt, min, max) => {
    const delay = computeBackoffDelayMs(attempt)
    expect(delay).toBeGreaterThanOrEqual(min)
    expect(delay).toBeLessThanOrEqual(max)
  })
})

describe('attachRetryInterceptor', () => {
  it.each<[string, Attempt]>([
    ['a 5xx by default', { status: 500 }],
    ['a deterministic 4xx', { status: 400 }],
    [
      'a canceled request',
      { error: Object.assign(new Error('canceled'), { code: 'ERR_CANCELED', config: {} }) },
    ],
    ['an error without request config', { error: new Error('no config at all') }],
  ])('never retries %s', async (_label, attempt) => {
    const { instance, calls } = clientFor([attempt], immediate)

    if (attempt.error) {
      await expect(instance.get('/things')).rejects.toBe(attempt.error)
    } else {
      await expect(instance.get('/things')).rejects.toThrow(`status code ${attempt.status}`)
    }
    expect(calls()).toBe(1)
  })

  it('re-dispatches an idempotent 5xx until it succeeds when opted in', async () => {
    const { instance, calls } = clientFor(
      [{ status: 500 }, { status: 200 }],
      immediate,
      undefined,
      true,
    )

    await expect(instance.get('/things')).resolves.toMatchObject({ status: 200 })
    expect(calls()).toBe(2)
  })

  it('gives up after MAX_RETRIES', async () => {
    const { instance, calls } = clientFor([{ status: 408 }], immediate)

    await expect(instance.get('/things')).rejects.toThrow('status code 408')
    expect(calls()).toBe(MAX_RETRIES + 1)
  })

  it('honors a configured retry budget', async () => {
    const { instance, calls } = clientFor([{ status: 429 }], immediate, 1)

    await expect(instance.get('/things')).rejects.toThrow('status code 429')
    expect(calls()).toBe(2)
  })

  it('never retries a non-idempotent method even on a retryable 429', async () => {
    const { instance, calls } = clientFor([{ status: 429 }], immediate)

    await expect(instance.post('/things', {})).rejects.toThrow('status code 429')
    expect(calls()).toBe(1)
  })

  it('waits out a 429 Retry-After instead of the backoff, capped at 10s', async () => {
    const { delays, schedule } = recordingScheduler()
    const { instance } = clientFor(
      [
        { status: 429, headers: { 'retry-after': '2' } },
        { status: 429, headers: { 'retry-after': '600' } },
        { status: 200 },
      ],
      schedule,
    )

    await expect(instance.get('/things')).resolves.toMatchObject({ status: 200 })
    expect(delays).toEqual([2000, 10_000])
  })

  it('backs off when a 429 carries no Retry-After', async () => {
    const { delays, schedule } = recordingScheduler()
    const { instance } = clientFor([{ status: 429 }, { status: 200 }], schedule)

    await expect(instance.get('/things')).resolves.toMatchObject({ status: 200 })
    expect(delays[0]).toBeGreaterThanOrEqual(300)
  })

  it('defaults to a setTimeout scheduler', async () => {
    vi.useFakeTimers()
    const { adapter } = adapterFor([{ status: 429 }, { status: 200 }])
    const instance = Axios.create({ adapter })
    attachRetryInterceptor(instance)

    const pending = instance.get('/things')
    await vi.advanceTimersByTimeAsync(1000)

    await expect(pending).resolves.toMatchObject({ status: 200 })
  })
})
