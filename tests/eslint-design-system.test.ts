// @vitest-environment node
import { fileURLToPath } from 'node:url'

import { ESLint } from 'eslint'
import tseslint from 'typescript-eslint'

import designSystem from '../presets/eslint-design-system.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))

const eslint = new ESLint({
  cwd: root,
  overrideConfigFile: true,
  overrideConfig: [
    {
      files: ['**/*.{ts,tsx}'],
      languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    ...designSystem,
  ],
})

/** The rule ids reported for `code` as if it were the file at `filePath`. */
async function lint(code: string, filePath = 'app/components/ui/badge.tsx') {
  const [result] = await eslint.lintText(code, { filePath })
  return result!.messages.map((message) => message.ruleId)
}

const COLOR = 'netix-design-system/no-raw-color'
const IMPORT = 'netix-design-system/no-app-imports'
const FOCUS = 'netix-design-system/focus-visible'

describe('netix-frontend/presets/eslint-design-system', () => {
  it.each([
    "const a = '#fff'",
    "const a = 'bg-[#0af3]'",
    "const a = '#A1B2C3'",
    "const a = '#a1b2c3d4'",
    "const a = 'rgb(0 0 0)'",
    "const a = 'rgba(0, 0, 0, 0.5)'",
    "const a = 'hsla(0 0% 0% / 1)'",
    "const a = 'shadow-[0_0_oklch(0.5_0_0)]'",
    "const a = 'oklab(0 0 0)'",
    'const a = `lch(${x} 0 0)`',
    'const a = <div style={{ color: "#000" }} />',
    'const a = <p>#bada55</p>',
  ])('reports the raw colour in %s', async (code) => {
    await expect(lint(code)).resolves.toEqual([COLOR])
  })

  it.each([
    "const a = 'bg-primary text-(--status-error)'",
    "const a = 'color-mix(in oklab, var(--primary) 50%, transparent)'",
    "const a = 'Issue #12 and #12345'",
    "const a = '[mask-image:linear-gradient(#000,transparent)]'",
    '// the old value was #ffffff\nconst a = 1',
    "const a = 'collab(1)'",
  ])('accepts %s', async (code) => {
    await expect(lint(code)).resolves.toEqual([])
  })

  it.each([
    "import { a } from '@/client/gen/user'",
    "import a from '@/client'",
    "import a from 'client/http'",
    "import a from '@/pages/home'",
    "import a from 'hooks/useMe'",
    "import a from '@/hooks/router'",
    "import a from 'conf/env'",
    "import a from '@/components/composites/data-table'",
    "import a from 'components/application/header'",
    "import a from 'netix-frontend/auth'",
    "import a from 'netix-frontend/tokens'",
    "export { a } from '@/client/http'",
    "export * from '@/pages/home'",
    "const a = import('@/client/http')",
  ])('reports the app import in %s', async (code) => {
    await expect(lint(code)).resolves.toEqual([IMPORT])
  })

  it.each([
    "import { cn } from '@/lib/utils'",
    "import { Button } from '@/components/ui/button'",
    "import { Button } from './button'",
    "import { cn } from 'netix-frontend/utils'",
    "import * as React from 'react'",
    'export const a = 1',
    'const a = import(name)',
  ])('accepts %s', async (code) => {
    await expect(lint(code)).resolves.toEqual([])
  })

  it('requires a keyboard focus treatment on the interactive primitives', async () => {
    const bare = 'export const Input = () => <input />'
    await expect(lint(bare, 'src/components/ui/input.tsx')).resolves.toEqual([FOCUS])
    await expect(lint(bare, 'src/components/ui/card.tsx')).resolves.toEqual([])
  })

  it.each([
    "const a = 'focus-visible:ring-2'",
    "const a = 'focus:outline-none'",
    "const a = 'data-[selected=true]:bg-accent'",
    "const a = 'data-highlighted:bg-accent'",
    'const a = <Button />',
  ])('accepts %s as a focus treatment', async (code) => {
    await expect(lint(code, 'app/components/ui/dialog.tsx')).resolves.toEqual([])
  })

  it('looks only at the copied primitives', async () => {
    const code = "import a from '@/client/http'\nconst b = '#fff'"
    await expect(lint(code, 'app/pages/home.tsx')).resolves.toEqual([])
  })

  it('passes the registry primitives apps copy', async () => {
    const registry = new ESLint({
      cwd: root,
      overrideConfigFile: true,
      overrideConfig: [
        {
          files: ['**/*.tsx'],
          languageOptions: { parser: tseslint.parser },
        },
        ...designSystem.map((config) => ({ ...config, files: ['registry/netix/ui/**/*.tsx'] })),
      ],
    })
    const results = await registry.lintFiles(['registry/netix/ui/**/*.tsx'])
    expect(results.length).toBeGreaterThan(10)
    expect(results.flatMap((result) => result.messages)).toEqual([])
  })
})
