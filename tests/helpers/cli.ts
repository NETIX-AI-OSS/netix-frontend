import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach } from 'vitest'

import type { ExecResult, Runner } from '../../src/cli/exec'

export const MINI_TEMPLATE = fileURLToPath(new URL('../fixtures/mini-template', import.meta.url))

export const ok = (stdout = ''): ExecResult => ({ code: 0, stdout, stderr: '' })
export const fail = (stderr = 'nope'): ExecResult => ({ code: 1, stdout: '', stderr })

export function tempDir(prefix: string, { copyFixture = false } = {}) {
  const dirs: string[] = []
  let current = ''

  beforeEach(() => {
    current = mkdtempSync(join(tmpdir(), prefix))
    dirs.push(current)
    if (copyFixture) cpSync(MINI_TEMPLATE, current, { recursive: true })
  })

  afterEach(() => {
    while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true })
  })

  return {
    get path() {
      return current
    },
    read: (rel: string) => readFileSync(join(current, rel), 'utf8'),
    extra: (extraPrefix = prefix) => {
      const dir = mkdtempSync(join(tmpdir(), extraPrefix))
      dirs.push(dir)
      return dir
    },
  }
}

export function makeCliRunner(failing: string[] = []) {
  const calls: string[] = []
  const runner: Runner = async (command, args) => {
    const line = [command, ...args].join(' ')
    calls.push(line)
    if (failing.some((pattern) => line.includes(pattern))) return fail('nope')
    if (line.includes('/contents/')) return ok('openapi: 3.1.0\n')
    if (line.includes('/commits?')) return ok('2026-08-30T00:00:00Z\n')
    if (line.includes('/tags')) return ok('v1.0.0\nv1.0.1\n')
    return ok()
  }
  return { calls, runner }
}

/** A DRF-shaped paginated OpenAPI list spec for testing schema column extraction. */
export const paginatedSpec = (endpoint: string, properties: string) => `openapi: 3.1.0
paths:
  ${endpoint}:
    get:
      responses:
        '200':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/PaginatedItemList'
components:
  schemas:
    PaginatedItemList:
      type: object
      properties:
        count: { type: integer }
        results:
          type: array
          items:
            $ref: '#/components/schemas/Item'
    Item:
      type: object
      properties:
${properties}
`
