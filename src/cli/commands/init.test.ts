// @vitest-environment node
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { makeCliRunner, MINI_TEMPLATE, tempDir } from '../../../tests/helpers/cli'
import { init } from './init'

const clack = vi.hoisted(() => ({
  intro: vi.fn(),
  outro: vi.fn(),
  cancel: vi.fn(),
  note: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  spinner: () => ({ start: vi.fn(), stop: vi.fn() }),
  text: vi.fn(),
  confirm: vi.fn(),
  multiselect: vi.fn(),
  isCancel: vi.fn(() => false),
}))
vi.mock('@clack/prompts', () => clack)

const parent = tempDir('netix-init-')

beforeEach(() => {
  vi.clearAllMocks()
})

const flagsFor = (dir: string, over = {}) => ({
  dir,
  yes: true,
  templatePath: MINI_TEMPLATE,
  services: 'data,cafm',
  ...over,
})

it('scaffolds end to end with --yes and runs every post-step', async () => {
  const dest = join(parent.path, 'ops-console-ui')
  const { calls, runner } = makeCliRunner()

  await expect(init(flagsFor(dest), runner)).resolves.toBe(0)

  expect(JSON.parse(readFileSync(join(dest, 'package.json'), 'utf8')).name).toBe('ops-console-ui')
  expect(existsSync(join(dest, 'app/client/http-cafm-service-client.ts'))).toBe(true)
  expect(readFileSync(join(dest, 'schema/cafm-service.yaml'), 'utf8')).toContain('openapi')
  // The user service rides along unasked, wired as a client, but never a module.
  expect(existsSync(join(dest, 'app/client/http-user-service-client.ts'))).toBe(true)
  expect(existsSync(join(dest, 'schema/user-service.yaml'))).toBe(true)
  expect(existsSync(join(dest, 'app/pages/user.tsx'))).toBe(false)
  expect(readFileSync(join(dest, 'app/pages/lazy.ts'), 'utf8')).not.toContain('UserPage')
  expect(readFileSync(join(dest, 'app/pages/cafm.tsx'), 'utf8')).toContain('CafmPage')
  expect(readFileSync(join(dest, 'app/lib/navigation.ts'), 'utf8')).toContain(
    "path: '/workspace/cafm',",
  )
  expect(calls.some((line) => line.startsWith('git init'))).toBe(true)
  expect(calls.some((line) => line.startsWith('pnpm install'))).toBe(true)
  expect(calls.some((line) => line.startsWith('pnpm generate:client'))).toBe(true)

  // git runs LAST so the scaffold commit captures the pulled schemas and the lockfile.
  const gitAt = calls.findIndex((line) => line.startsWith('git init'))
  expect(gitAt).toBeGreaterThan(calls.findIndex((line) => line.includes('/contents/')))
  expect(gitAt).toBeGreaterThan(calls.findIndex((line) => line.startsWith('pnpm install')))
  expect(gitAt).toBeGreaterThan(calls.findIndex((line) => line.startsWith('pnpm generate:client')))
  expect(calls.at(-1)).toContain('git commit')

  const [note] = clack.note.mock.calls.at(-1) as [string, string]
  expect(note.split('\n').slice(0, 2)).toEqual(['cd ' + dest, 'pnpm dev'])
})

it('skips turned-off post-steps and lists them in Next steps in run order', async () => {
  const dest = join(parent.path, 'unfinished-ui')
  const { calls, runner } = makeCliRunner()

  await expect(
    init(flagsFor(dest, { install: false, schemas: false, generate: false, git: false }), runner),
  ).resolves.toBe(0)

  expect(calls.some((line) => line.startsWith('git init'))).toBe(false)
  expect(calls.some((line) => line.startsWith('pnpm install'))).toBe(false)
  expect(calls.some((line) => line.includes('/contents/'))).toBe(false)

  const [note] = clack.note.mock.calls.at(-1) as [string, string]
  expect(note.split('\n').slice(0, 5)).toEqual([
    'cd ' + dest,
    'pnpm install',
    'pnpm sync:theme-init',
    'npx netix schema pull',
    'pnpm dev',
  ])
})

it.each([true, false])(
  'keeps the selected library theme init in sync (install=%s)',
  async (install) => {
    const source = join(parent.path, 'template')
    cpSync(MINI_TEMPLATE, source, { recursive: true })
    const file = join(source, 'package.json')
    const config = JSON.parse(readFileSync(file, 'utf8')) as { scripts: Record<string, string> }
    config.scripts['sync:theme-init'] = 'node scripts/sync-theme-init.mjs'
    writeFileSync(file, JSON.stringify(config))

    const dest = join(parent.path, 'theme-probe')
    const { calls, runner } = makeCliRunner()
    await expect(init(flagsFor(dest, { templatePath: source, install }), runner)).resolves.toBe(0)

    if (install) {
      const syncAt = calls.indexOf('pnpm sync:theme-init')
      expect(syncAt).toBeGreaterThan(calls.indexOf('pnpm install'))
      expect(syncAt).toBeLessThan(calls.indexOf('pnpm generate:client'))
    } else {
      expect(calls).not.toContain('pnpm sync:theme-init')
      const [note] = clack.note.mock.calls.at(-1) as [string, string]
      expect(note.split('\n').slice(0, 3)).toEqual([
        'cd ' + dest,
        'pnpm install',
        'pnpm sync:theme-init',
      ])
    }
  },
)

it('names pnpm generate:client on its own when only that step is left', async () => {
  const dest = join(parent.path, 'ungenerated-ui')
  const { runner } = makeCliRunner(['pnpm generate:client'])

  await expect(init(flagsFor(dest, { git: false }), runner)).resolves.toBe(0)

  const [note] = clack.note.mock.calls.at(-1) as [string, string]
  expect(note.split('\n').slice(0, 3)).toEqual(['cd ' + dest, 'pnpm generate:client', 'pnpm dev'])
})

it('wires only the always-on user service when none is selected', async () => {
  const dest = join(parent.path, 'bare-ui')
  const { calls, runner } = makeCliRunner()

  await expect(init(flagsFor(dest, { services: '' }), runner)).resolves.toBe(0)

  expect(existsSync(join(dest, 'app/client/http-data-service-client.ts'))).toBe(false)
  expect(existsSync(join(dest, 'schema/data-service.yaml'))).toBe(false)
  expect(readFileSync(join(dest, 'vite.config.ts'), 'utf8')).not.toContain('/data-api')

  // Every app authenticates, so user management is not optional.
  expect(existsSync(join(dest, 'app/client/http-user-service-client.ts'))).toBe(true)
  expect(readFileSync(join(dest, 'app/config/env.ts'), 'utf8')).toContain(
    "userService: serviceUrl('user.api', '/user-api')",
  )
  expect(existsSync(join(dest, 'app/pages/user.tsx'))).toBe(false)
  expect(readFileSync(join(dest, 'vite.config.ts'), 'utf8').match(/'\/user-api'/g)).toHaveLength(1)
  expect(calls.some((line) => line.includes('user-management'))).toBe(true)
  expect(calls.some((line) => line.startsWith('pnpm generate:client'))).toBe(true)
})

it('keeps going when a post-step fails and says what to finish manually', async () => {
  const dest = join(parent.path, 'flaky-ui')
  const { runner } = makeCliRunner(['pnpm install'])

  await expect(init(flagsFor(dest), runner)).resolves.toBe(0)
  expect(clack.log.warn).toHaveBeenCalledWith(expect.stringContaining('finish manually'))
})

it('collects answers from prompts when flags are missing', async () => {
  const dest = join(parent.path, 'asked-ui')
  clack.text
    .mockImplementationOnce(async (opts: { validate?: (v?: string) => string | undefined }) => {
      expect(opts.validate?.('')).toBeTruthy()
      expect(opts.validate?.(dest)).toBeUndefined()
      return dest
    })
    .mockImplementationOnce(
      async (opts: { validate?: (v?: string) => string | undefined; defaultValue?: string }) => {
        expect(opts.validate?.('Bad Name')).toBeTruthy()
        expect(opts.validate?.('asked-ui')).toBeUndefined()
        expect(opts.validate?.('')).toBeUndefined()
        expect(opts.defaultValue).toBe('asked-ui')
        return 'asked-ui'
      },
    )
    .mockResolvedValueOnce('Asked UI')
    .mockResolvedValueOnce('acme.dev')
    .mockImplementationOnce(async (opts: { validate?: (v?: string) => string | undefined }) => {
      expect(opts.validate?.('nope')).toBeTruthy()
      expect(opts.validate?.('99999')).toBeTruthy()
      expect(opts.validate?.('')).toBeUndefined()
      return '4000'
    })
  clack.multiselect.mockResolvedValueOnce(['data'])
  clack.confirm.mockResolvedValueOnce(true)
  const { runner } = makeCliRunner()

  await expect(init({ templatePath: MINI_TEMPLATE }, runner)).resolves.toBe(0)
  expect(existsSync(join(dest, 'app/pages/profile.tsx'))).toBe(false)
  expect(readFileSync(join(dest, 'index.html'), 'utf8')).toContain('<title>Asked UI</title>')
  expect(readFileSync(join(dest, 'vite.config.ts'), 'utf8')).toContain('port: 4000,')

  const { options } = clack.multiselect.mock.calls[0]?.[0] as { options: Array<{ value: string }> }
  expect(options.map((option) => option.value)).not.toContain('user')
})

it('suggests a title without the -ui plumbing suffix', async () => {
  const dest = join(parent.path, 'billing-console-ui')
  const seen: string[] = []
  clack.text.mockImplementation(async (opts: { message: string; defaultValue?: string }) => {
    seen.push(`${opts.message}=${opts.defaultValue ?? ''}`)
    return opts.defaultValue ?? dest
  })
  clack.multiselect.mockResolvedValueOnce(['data'])
  clack.confirm.mockResolvedValueOnce(false)

  await expect(
    init({ dir: dest, templatePath: MINI_TEMPLATE }, makeCliRunner().runner),
  ).resolves.toBe(0)
  expect(seen.some((s) => s === 'Display title=Billing Console')).toBe(true)
  expect(seen.some((s) => s.includes('Billing Console Ui'))).toBe(false)
  expect(readFileSync(join(dest, 'index.html'), 'utf8')).toContain('<title>Billing Console</title>')
})

it('cancels cleanly when the user aborts a prompt', async () => {
  const cancelToken = Symbol('cancel')
  clack.text.mockResolvedValueOnce(cancelToken)
  clack.isCancel.mockReturnValueOnce(true)
  const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never)

  await expect(init({}, makeCliRunner().runner)).rejects.toBe(cancelToken)
  expect(clack.cancel).toHaveBeenCalledWith('init cancelled')
  expect(exit).toHaveBeenCalledWith(1)
  exit.mockRestore()
})

it('refuses a non-empty target directory', async () => {
  const dest = join(parent.path, 'taken')
  mkdirSync(dest)
  writeFileSync(join(dest, 'x'), '')
  await expect(init(flagsFor(dest), makeCliRunner().runner)).resolves.toBe(1)
})

it('refuses unknown services and non-kebab names', async () => {
  const { runner } = makeCliRunner()
  await expect(
    init(flagsFor(join(parent.path, 'a-ui'), { services: 'bogus' }), runner),
  ).resolves.toBe(1)
  await expect(
    init(flagsFor(join(parent.path, 'b-ui'), { name: 'Bad Name' }), runner),
  ).resolves.toBe(1)
  await expect(init(flagsFor(join(parent.path, 'c-ui'), { port: '0' }), runner)).resolves.toBe(1)
})

it('reports preflight and tarball template acquisition failures', async () => {
  await expect(
    init(
      flagsFor(join(parent.path, 'missing-ui'), { templatePath: '/not/a/real/template' }),
      makeCliRunner().runner,
    ),
  ).resolves.toBe(1)
  expect(clack.log.error).toHaveBeenCalledWith(expect.stringContaining('template path not found'))

  const { runner } = makeCliRunner(['tarball'])
  await expect(
    init({ dir: join(parent.path, 'tarball-fail-ui'), yes: true, services: 'data' }, runner),
  ).resolves.toBe(1)
  expect(clack.log.error).toHaveBeenCalledWith(expect.stringContaining('nope'))
})
