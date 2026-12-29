// @vitest-environment node
import { fileURLToPath } from 'node:url'

import { ESLint } from 'eslint'

import base from '../presets/eslint.mjs'
import strict from '../presets/eslint-strict.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))

const baseEslint = new ESLint({
  cwd: root,
  overrideConfigFile: true,
  overrideConfig: base,
})

const strictEslint = new ESLint({
  cwd: root,
  overrideConfigFile: true,
  overrideConfig: strict,
})

async function lint(linter: ESLint, code: string, filePath = 'src/example.ts') {
  const [result] = await linter.lintText(code, { filePath })
  return result!.messages.map((message) => ({
    ruleId: message.ruleId,
    severity: message.severity,
  }))
}

describe('netix-frontend/presets/eslint', () => {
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

    const messages = await lint(baseEslint, code)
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

    const messages = await lint(baseEslint, code)
    expect(messages).toEqual([])
  })

  it('fails on unused variables but allows an underscore prefix', async () => {
    const code = ['export function demo(_ignored: number) {', '  const unused = 1', '}'].join('\n')

    for (const linter of [baseEslint, strictEslint]) {
      const messages = await lint(linter, code)
      expect(messages).toEqual([{ ruleId: '@typescript-eslint/no-unused-vars', severity: 2 }])
    }
  })

  it('keeps eslint-strict linting JavaScript files as well as TypeScript files', async () => {
    const jsCode = [
      "import { readFileSync } from 'node:fs'",
      'export function demo() {',
      '  const unused = 1',
      '  try {',
      '    console.log("debug")',
      '  } catch {}',
      '}',
    ].join('\n')

    const messages = await lint(strictEslint, jsCode, 'src/example.js')
    const rules = messages.map((m) => m.ruleId)

    expect(rules).toContain('unused-imports/no-unused-imports')
    expect(rules).toContain('@typescript-eslint/no-unused-vars')
    expect(rules).toContain('no-console')
    expect(rules).toContain('no-empty')
  })
})
