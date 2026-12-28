// @vitest-environment node
import { fileURLToPath } from 'node:url'

import { ESLint } from 'eslint'

import base from '../presets/eslint.mjs'
import strict from '../presets/eslint-strict.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))

const eslint = new ESLint({
  cwd: root,
  overrideConfigFile: true,
  overrideConfig: base,
})

async function lint(code: string, filePath = 'src/example.ts') {
  const [result] = await eslint.lintText(code, { filePath })
  return result!.messages.map((message) => ({
    ruleId: message.ruleId,
    severity: message.severity,
  }))
}

describe('netix-frontend/presets/eslint', () => {
  it('keeps eslint-strict pointing to the hardened base preset', () => {
    expect(strict).toBe(base)
  })

  it('rejects explicit any, ts-ignore, undescribed ts-expect-error, empty catch, unused imports, and console.log', async () => {
    const code = [
      "import { readFileSync } from 'node:fs'",
      'export function demo(value: any) {',
      '  // @ts-ignore',
      '  const a: number = value',
      '  // @ts-expect-error',
      '  const b: string = a',
      '  try {',
      '    console.log(b)',
      '  } catch {}',
      '}',
    ].join('\n')

    const messages = await lint(code)
    const rules = messages.map((m) => m.ruleId)

    expect(rules).toContain('unused-imports/no-unused-imports')
    expect(rules).toContain('@typescript-eslint/no-explicit-any')
    expect(rules).toContain('@typescript-eslint/ban-ts-comment')
    expect(rules).toContain('no-console')
    expect(rules).toContain('no-empty')
  })

  it('allows ts-expect-error with description and console.warn / console.error', async () => {
    const code = [
      'export function demo(value: unknown): number {',
      '  console.warn("warn")',
      '  console.error("error")',
      '  // @ts-expect-error intentional narrow coercion for test coverage',
      '  return value',
      '}',
    ].join('\n')

    const messages = await lint(code)
    expect(messages).toEqual([])
  })
})
