// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  ApiError,
  getErrorStatusCode,
  isApiError,
  isRetryableError,
  isRetryableStatus,
} from './errors'

describe('ApiError', () => {
  it('joins messages into the Error message and the compat aliases', () => {
    const error = new ApiError(400, ['Name is required.', 'Email is invalid.'])

    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('ApiError')
    expect(error.message).toBe('Name is required., Email is invalid.')
    expect(error.errorMessage).toBe('Name is required., Email is invalid.')
    expect(error.status).toBe(400)
    expect(error.statusCode).toBe(400)
    expect(error.retryAfterMs).toBeUndefined()
    expect(error.context).toBeUndefined()
  })

  it('falls back to the status when there are no messages', () => {
    const error = new ApiError(500, [])

    expect(error.message).toBe('HTTP 500')
    expect(error.errorMessage).toBe('')
  })

  it('carries retryAfterMs and context', () => {
    const error = new ApiError(429, ['Too many requests'], {
      retryAfterMs: 1500,
      context: { client: 'cafm' },
    })

    expect(error.retryAfterMs).toBe(1500)
    expect(error.context).toEqual({ client: 'cafm' })
  })
})

describe('isApiError', () => {
  it('guards on the class, not a brand', () => {
    expect(isApiError(new ApiError(404, ['Nope']))).toBe(true)
    expect(isApiError(new Error('Nope'))).toBe(false)
    expect(isApiError({ statusCode: 404, messages: [] })).toBe(false)
  })
})

describe('getErrorStatusCode', () => {
  it('reads an ApiError directly', () => {
    expect(getErrorStatusCode(new ApiError(404, ['Nope']))).toBe(404)
  })

  it('reads a raw axios or response-shaped error', () => {
    expect(getErrorStatusCode({ isAxiosError: true, response: { status: 503 } })).toBe(503)
    expect(getErrorStatusCode({ response: { status: 500 } })).toBe(500)
  })

  it('treats a response-less axios error as the network sentinel', () => {
    expect(getErrorStatusCode({ isAxiosError: true, code: 'ERR_NETWORK' })).toBe(0)
    expect(getErrorStatusCode({ isAxiosError: true, response: { status: '503' } })).toBe(0)
  })

  it('returns null for anything else', () => {
    expect(getErrorStatusCode(new Error('boom'))).toBeNull()
    expect(getErrorStatusCode('boom')).toBeNull()
  })
})

describe('isRetryableStatus', () => {
  it.each([0, 408, 429, 500, 504])('retries %s', (status) => {
    expect(isRetryableStatus(status)).toBe(true)
  })

  it.each([null, 400, 401, 403, 404, 422, 499])('does not retry %s', (status) => {
    expect(isRetryableStatus(status)).toBe(false)
  })
})

describe('isRetryableError', () => {
  it('follows the status of the error', () => {
    expect(isRetryableError(new ApiError(503, ['Down']))).toBe(true)
    expect(isRetryableError({ isAxiosError: true, code: 'ERR_NETWORK' })).toBe(true)
    expect(isRetryableError(new ApiError(404, ['Nope']))).toBe(false)
    expect(isRetryableError(new Error('boom'))).toBe(false)
  })

  it('never retries a cancelled request, whatever its status', () => {
    expect(isRetryableError({ isAxiosError: true, code: 'ERR_CANCELED' })).toBe(false)
    expect(isRetryableError({ code: 'ERR_CANCELED', response: { status: 503 } })).toBe(false)
  })
})
