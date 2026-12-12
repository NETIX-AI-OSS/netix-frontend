// @vitest-environment node
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// @ts-expect-error the generator is plain untyped ESM, imported here only to test it
import * as gen from '../../scripts/gen-tokens.mjs'

const {
  buildAll,
  buildPresetCjs,
  buildStyleNamesTs,
  buildStylesCss,
  buildTokensCss,
  buildTokensTs,
  buildVarsCss,
  check,
  flatten,
  loadTokens,
  main,
  resolve,
  ROOT,
  write,
} = gen

const src = loadTokens()
const tokensCss = buildTokensCss(src)
const varsCss = buildVarsCss(src)

/** A throwaway repo carrying only the generator's inputs. */
const fixtureRoot = () => {
  let root = ''
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'netix-tokens-'))
    cpSync(join(ROOT, 'tokens'), join(root, 'tokens'), { recursive: true })
    mkdirSync(join(root, 'src/tokens'), { recursive: true })
    cpSync(join(ROOT, 'src/tokens/theme-init.js'), join(root, 'src/tokens/theme-init.js'))
    mkdirSync(join(root, 'node_modules/shadcn/dist'), { recursive: true })
    cpSync(
      join(ROOT, 'node_modules/shadcn/dist/tailwind.css'),
      join(root, 'node_modules/shadcn/dist/tailwind.css'),
    )
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))
  return () => root
}

describe('flatten', () => {
  it('picks the requested mode and appends the radius scale', () => {
    const light = Object.fromEntries(flatten(src, 'light'))
    const dark = Object.fromEntries(flatten(src, 'dark'))
    expect(light['primary']).toBe('#196796')
    expect(dark['primary']).toBe('#196796')
    expect(light['background']).not.toBe(dark['background'])
    expect(light['cat-1']).toBe(dark['cat-1'])
    expect(light['radius-lg']).toBe('0.625rem')
  })
})

describe('resolve', () => {
  it('follows var() chains, leaves unknown references alone, and breaks cycles', () => {
    expect(
      resolve([
        ['a', 'var(--b)'],
        ['b', 'var(--c)'],
        ['c', '#fff'],
        ['d', '700 14px var(--missing)'],
      ]),
    ).toEqual({ a: '#fff', b: '#fff', c: '#fff', d: '700 14px var(--missing)' })
    expect(
      resolve([
        ['a', 'var(--b)'],
        ['b', 'var(--a)'],
      ]),
    ).toEqual({ a: 'var(--b)', b: 'var(--b)' })
  })
})

describe('tokens.css', () => {
  const dark = tokensCss.slice(tokensCss.indexOf('.dark {'), tokensCss.indexOf('@theme inline'))

  it('declares dark variant, fonts, Nova markers, and bans legacy tokens', () => {
    expect(tokensCss).toContain('@custom-variant dark (&:is(.dark *));')
    expect(tokensCss).toContain("src: url('../fonts/archivo-700.woff2') format('woff2');")
    for (const marker of [
      '--primary: #196796;',
      '--accent:',
      '--primary-2:',
      '--status-success-foreground:',
      '--type-display-size:',
      "--typeface-body: 'Archivo'",
      '--space-12:',
      '--chart-categorical-5:',
      '--chart-diverging-positive:',
    ]) {
      expect(tokensCss).toContain(marker)
    }
    expect(tokensCss).not.toContain('--brand')
    expect(tokensCss).not.toContain('--tint')
    expect(tokensCss).not.toContain('Inter')
  })

  it('keeps mode-invariant tokens out of .dark while emitting dark overrides', () => {
    for (const invariant of ['--cat-1:', '--space-4:', '--primary:', '--status-success:']) {
      expect(dark).not.toContain(invariant)
    }
    for (const override of [
      '--background:',
      '--status-neutral:',
      '--status-neutral-foreground:',
      '--status-info-border:',
      '--chart-sequential-1:',
      '--chart-sequential-5:',
    ]) {
      expect(dark).toContain(override)
    }
  })

  it('maps Tailwind colours, fonts, radius scale, focus ring, and reduced-motion guard', () => {
    expect(tokensCss).toContain('--color-primary: var(--primary);')
    expect(tokensCss).toContain('--color-notice-advisory-surface: var(--notice-advisory-surface);')
    expect(tokensCss).toContain('--font-sans: var(--typeface-body);')
    expect(tokensCss).toContain('--font-heading: var(--typeface-display);')
    expect(tokensCss).toMatch(/@theme \{\n {2}--radius: 0\.625rem;/)
    expect(tokensCss).toContain('--radius-2xl: calc(var(--radius) * 1.8);')
    expect(tokensCss).toContain(
      '--animate-shimmer: shimmer var(--shimmer-duration, 1.5s) linear infinite;',
    )
    expect(tokensCss).toContain('outline: 2px solid var(--ring);')
    expect(tokensCss).toContain('@media (prefers-reduced-motion: reduce) {')
    expect(tokensCss).not.toContain('[data-density')
    expect(tokensCss).not.toContain('\n\n\n')
  })
})

describe('styles.css', () => {
  const css = buildStylesCss()

  it('imports Tailwind, the token layer and the vendored shadcn sheet in order', () => {
    const tailwind = css.indexOf("@import 'tailwindcss';")
    const tokens = css.indexOf("@import './tokens/tokens.css';")
    const shadcn = css.indexOf("@import './shadcn-tailwind.css';")
    expect(tailwind).toBeGreaterThan(-1)
    expect(tokens).toBeGreaterThan(tailwind)
    expect(shadcn).toBeGreaterThan(tokens)
  })

  it('vendors the enter/exit animation utilities the base-nova components use', () => {
    for (const utility of [
      '@utility animate-in',
      '@utility animate-out',
      '@utility fade-in-0',
      '@utility zoom-out-95',
      '@utility slide-in-from-right-2',
    ])
      expect(css).toContain(utility)
  })
})

describe('vars.css', () => {
  it('covers OS preference and [data-theme] overrides without Tailwind syntax', () => {
    expect(varsCss).toContain(":root,\n[data-theme='light'] {")
    expect(varsCss).toContain(":root:not([data-theme='light']):not(.light) {")
    expect(varsCss).toContain(".dark,\n[data-theme='dark'] {")
    expect(varsCss).toContain('color-scheme: dark;')
    expect(varsCss).not.toContain('@theme')
    expect(varsCss).not.toContain('@apply')
    expect(varsCss).not.toContain('@custom-variant')
  })
})

describe('preset.cjs', () => {
  const preset = () => {
    const module = { exports: {} }
    new Function('module', 'exports', buildPresetCjs(src))(module, module.exports)
    return module.exports as {
      darkMode: string[]
      theme: { extend: { colors: Record<string, string>; [key: string]: unknown } }
    }
  }

  it('wraps every colour for v3 opacity modifiers and exposes non-colour scales', () => {
    const { darkMode, theme } = preset()
    expect(darkMode).toEqual(['class'])
    expect(theme.extend.colors.primary).toBe(
      'color-mix(in srgb, var(--primary) calc(<alpha-value> * 100%), transparent)',
    )
    expect(Object.keys(theme.extend.colors)).toHaveLength(Object.keys(src.tailwind.colors).length)
    expect(theme.extend.borderRadius).toMatchObject({ lg: 'var(--radius-lg)' })
    expect(theme.extend.boxShadow).toMatchObject({ popover: 'var(--shadow-popover)' })
    expect(theme.extend.fontFamily).toMatchObject({ sans: 'var(--typeface-body)' })
    expect(theme.extend.animation).toMatchObject({
      shimmer: 'shimmer var(--shimmer-duration, 1.5s) linear infinite',
    })
    expect(theme.extend.keyframes).toMatchObject({
      shimmer: { '100%': { 'background-position': '-200% 0' } },
    })
    expect(theme.extend.borderWidth).toBeUndefined()
  })
})

describe('tokens.ts', () => {
  const ts = buildTokensTs(src)

  it('emits resolved literals matching prettier formatting rules', () => {
    expect(ts).toContain('export const tokens = {')
    expect(ts).toContain("    primary: '#196796',")
    expect(ts).toContain("    'chart-categorical-5':")
    expect(ts).toContain("    'typeface-body':\n      \"'Archivo'")
    expect(ts).toContain('} as const')
    const lines: string[] = ts.split('\n')
    expect(lines.every((line) => line.length <= 100 || !line.includes(': '))).toBe(true)
  })
})

describe('style layer', () => {
  it('binds the default style to :root and emits non-default styles after it', () => {
    expect(tokensCss).toContain(":root,\n[data-style='nova'] {")
    expect(varsCss).toContain(":root,\n[data-style='nova'] {")
    expect(tokensCss.indexOf("[data-style='rhea']")).toBeGreaterThan(
      tokensCss.indexOf(':root,\n[data-style='),
    )

    const rest = tokensCss.slice(tokensCss.indexOf("[data-style='rhea']"))
    const rhea = rest.slice(0, rest.indexOf('}'))
    expect(rhea).toContain('--radius-control: var(--radius-pill);')
    expect(rhea).not.toContain('--radius-lg:')
    expect(rhea).not.toContain('--primary:')
  })

  it('declares shape aliases in @theme, keeps style token parity, and emits STYLE_NAMES', () => {
    const theme = tokensCss.slice(tokensCss.indexOf('@theme {'))
    for (const alias of [
      '--radius-control:',
      '--radius-surface:',
      '--radius-panel:',
      '--radius-item:',
    ]) {
      expect(theme).toContain(alias)
    }
    const styles = src.styles as Record<string, Record<string, string>>
    const shapes = Object.values(styles).map((tokens) => Object.keys(tokens).join(','))
    expect(new Set(shapes).size).toBe(1)
    expect(buildStyleNamesTs(src)).toContain("export const STYLE_NAMES = ['nova', 'rhea'] as const")
  })
})

describe('write, check, and main', () => {
  const getRoot = fixtureRoot()
  const log = vi.fn()

  beforeEach(() => log.mockClear())

  it('reports drift before generation, then writes every artifact cleanly', () => {
    const root = getRoot()
    const fonts = src.font.faces.map((face: { file: string }) => `dist/fonts/${face.file}`)
    expect(check(root, src)).toEqual([
      ...Object.keys(buildAll(src, root)),
      ...fonts,
      'dist/fonts/OFL.txt',
      'dist/shadcn-tailwind.css',
    ])

    write(root, src)
    expect(check(root, src)).toEqual([])
    expect(readFileSync(join(root, 'dist/tokens/theme-init.js'), 'utf8')).toContain('netix-theme')
    expect(readFileSync(join(root, 'dist/fonts/archivo-400.woff2')).byteLength).toBeGreaterThan(0)
    expect(readFileSync(join(root, 'dist/shadcn-tailwind.css'), 'utf8')).toContain(
      '@custom-variant data-open',
    )
  })

  it.each(['dist/tokens/vars.css', 'dist/fonts/archivo-500.woff2'])(
    'detects drift in %s',
    (relPath) => {
      const root = getRoot()
      write(root, src)
      writeFileSync(join(root, relPath), '/* drifted */')
      expect(check(root, src)).toEqual([relPath])
    },
  )

  it('generates, passes --check, and exits non-zero when an artifact drifts', () => {
    const root = getRoot()
    expect(main([], root, log)).toBe(0)
    expect(log).toHaveBeenCalledWith('tokens: generated')
    expect(main(['--check'], root, log)).toBe(0)
    expect(log).toHaveBeenCalledWith('tokens: up to date')

    writeFileSync(join(root, 'src/tokens/tokens.ts'), 'export const tokens = {}')
    expect(main(['--check'], root, log)).toBe(1)
    expect(log).toHaveBeenLastCalledWith(expect.stringContaining('src/tokens/tokens.ts'))
  })
})

it('keeps the committed artifacts in sync with the source', () => {
  expect(check(ROOT, src)).toEqual([])
})
