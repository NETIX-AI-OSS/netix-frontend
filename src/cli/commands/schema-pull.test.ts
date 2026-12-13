// @vitest-environment node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { fail, ok, tempDir } from '../../../tests/helpers/cli'
import type { ExecResult, Runner } from '../exec'
import { loadManifest } from '../services'
import { detectServices, schemaPull } from './schema-pull'

const manifest = loadManifest()

const FRESH = '2026-08-30T00:00:00Z'
const STALE = '2025-01-01T00:00:00Z'
const NOW = Date.parse('2026-09-01T00:00:00Z')

const makeRunner = (
  spec: ExecResult,
  commitResult: ExecResult = ok(`${FRESH}\n`),
): { calls: string[][]; runner: Runner } => {
  const calls: string[][] = []
  const runner: Runner = async (command, args) => {
    calls.push([command, ...args])
    if (args.some((arg) => arg.includes('/contents/'))) return spec
    if (args.some((arg) => arg.includes('/commits?'))) return commitResult
    return ok('')
  }
  return { calls, runner }
}

const dir = tempDir('netix-schema-')

describe('detectServices', () => {
  it('reads service keys from existing schema files', () => {
    mkdirSync(join(dir.path, 'schema'))
    writeFileSync(join(dir.path, 'schema/cafm-service.yaml'), '')
    writeFileSync(join(dir.path, 'schema/data-service.yaml'), '')
    writeFileSync(join(dir.path, 'schema/unrelated.txt'), '')
    expect(detectServices(dir.path, manifest).sort()).toEqual(['cafm', 'data'])
  })

  it('reads wired services from orval.config.ts even before a first successful pull', () => {
    writeFileSync(
      join(dir.path, 'orval.config.ts'),
      "export default defineConfig({\n  'asset-service': {\n  },\n})\n",
    )
    expect(detectServices(dir.path, manifest)).toEqual(['asset'])
  })

  it('unions orval blocks and schema files, in manifest order', () => {
    writeFileSync(join(dir.path, 'orval.config.ts'), "defineConfig({\n  'cafm-service': {},\n})\n")
    mkdirSync(join(dir.path, 'schema'))
    writeFileSync(join(dir.path, 'schema/data-service.yaml'), '')
    writeFileSync(join(dir.path, 'schema/cafm-service.yaml'), '')
    expect(detectServices(dir.path, manifest)).toEqual(['cafm', 'data'])
  })

  it('returns nothing without an orval config or schema directory', () => {
    expect(detectServices(dir.path, manifest)).toEqual([])
  })
})

it('pulls specs, writes them and reports success', async () => {
  const { runner } = makeRunner(ok('openapi: 3.1.0\n'))
  const result = await schemaPull({
    cwd: dir.path,
    manifest,
    services: ['cafm'],
    runner,
    now: () => NOW,
  })
  expect(result.pulled).toEqual(['cafm'])
  expect(result.failures).toEqual([])
  expect(result.warnings).toEqual([])
  expect(readFileSync(join(dir.path, 'schema/cafm-service.yaml'), 'utf8')).toBe('openapi: 3.1.0\n')
})

it('warns when the backend snapshot is stale, and skips warning when commit date is unavailable', async () => {
  const stale = await schemaPull({
    cwd: dir.path,
    manifest,
    services: ['data'],
    runner: makeRunner(ok('openapi: 3.1.0\n'), ok(`${STALE}\n`)).runner,
    now: () => NOW,
  })
  expect(stale.warnings[0]).toContain('may be stale')

  const unknown = await schemaPull({
    cwd: dir.path,
    manifest,
    services: ['data'],
    runner: makeRunner(ok('openapi: 3.1.0\n'), fail('rate limited')).runner,
    now: () => NOW,
  })
  expect(unknown.pulled).toEqual(['data'])
  expect(unknown.warnings).toEqual([])
  expect(unknown.failures).toEqual([])
})

it('records a failure when the fetch errors and keeps going', async () => {
  const { runner } = makeRunner(fail('boom'))
  const result = await schemaPull({
    cwd: dir.path,
    manifest,
    services: ['cafm', 'nope'],
    runner,
    now: () => NOW,
  })
  expect(result.failures).toHaveLength(2)
  expect(result.failures[1]).toContain('unknown service')
  expect(existsSync(join(dir.path, 'schema/cafm-service.yaml'))).toBe(false)
})

it('describes the plan without touching the network on --dry-run', async () => {
  const lines: string[] = []
  const { calls, runner } = makeRunner(ok('unused'))
  const result = await schemaPull({
    cwd: dir.path,
    manifest,
    services: ['user'],
    dryRun: true,
    runner,
    log: (line) => lines.push(line),
    now: () => NOW,
  })
  expect(result.pulled).toEqual(['user'])
  expect(calls).toEqual([])
  expect(lines[0]).toContain('NETIX-AI/user-management')
})

it('detects services from disk when none are passed, and warns when none exist', async () => {
  const empty = await schemaPull({
    cwd: dir.path,
    manifest,
    runner: makeRunner(ok('x')).runner,
    now: () => NOW,
  })
  expect(empty.warnings[0]).toContain('no services selected')

  mkdirSync(join(dir.path, 'schema'))
  writeFileSync(join(dir.path, 'schema/notification-service.yaml'), '')
  const { runner } = makeRunner(ok('openapi: 3.1.0\n'))
  const detected = await schemaPull({ cwd: dir.path, manifest, runner, now: () => NOW })
  expect(detected.pulled).toEqual(['notification'])
})

describe('generate', () => {
  it('runs pnpm generate:client after a successful pull', async () => {
    const { calls, runner } = makeRunner(ok('openapi: 3.1.0\n'))
    const result = await schemaPull({
      cwd: dir.path,
      manifest,
      services: ['cafm'],
      generate: true,
      runner,
      now: () => NOW,
    })
    expect(result.generated).toBe(true)
    expect(result.failures).toEqual([])
    expect(calls).toContainEqual(['pnpm', 'generate:client'])
  })

  it('reports a generate failure without hiding the pulled specs', async () => {
    const runner: Runner = async (command, args) => {
      if (command === 'pnpm') return fail('boom')
      if (args.some((arg) => arg.includes('/contents/'))) return ok('openapi: 3.1.0\n')
      return ok(`${FRESH}\n`)
    }
    const result = await schemaPull({
      cwd: dir.path,
      manifest,
      services: ['data'],
      generate: true,
      runner,
      now: () => NOW,
    })
    expect(result.pulled).toEqual(['data'])
    expect(result.generated).toBe(false)
    expect(result.failures[0]).toContain('generate:client failed')
  })

  it('never generates on a dry run or when nothing was pulled', async () => {
    const dry = makeRunner(ok('unused'))
    await schemaPull({
      cwd: dir.path,
      manifest,
      services: ['user'],
      dryRun: true,
      generate: true,
      runner: dry.runner,
      now: () => NOW,
    })
    expect(dry.calls).toEqual([])

    const failing = makeRunner(fail('boom'))
    const result = await schemaPull({
      cwd: dir.path,
      manifest,
      services: ['user'],
      generate: true,
      runner: failing.runner,
      now: () => NOW,
    })
    expect(result.generated).toBe(false)
    expect(failing.calls.some((call) => call[0] === 'pnpm')).toBe(false)
  })
})
