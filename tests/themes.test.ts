// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import {
  createThemeRegistry,
  isThemeAppearanceSetting,
  PRESET_THEMES,
  resolveThemeAppearance,
} from '../themes/index.js'

const dir = fileURLToPath(new URL('../themes/', import.meta.url))
const files = readdirSync(dir)
  .filter((file) => file.endsWith('.json'))
  .sort()

const appDefault = { name: 'default', title: 'Default', cssVars: {} }

describe('netix-frontend/themes', () => {
  it('lists every preset file once, named after its file', () => {
    expect(PRESET_THEMES.map((theme) => `${theme.name}.json`)).toEqual(files)
    expect(files).toHaveLength(42)
  })

  it('serves each preset exactly as its JSON file, so `netix-frontend/themes/<name>.json` agrees', () => {
    for (const theme of PRESET_THEMES) {
      expect(theme).toEqual(JSON.parse(readFileSync(`${dir}${theme.name}.json`, 'utf8')))
      expect(theme.cssVars?.light).toBeDefined()
      expect(theme.cssVars?.dark).toBeDefined()
    }
  })

  it('keeps the default theme with the app and puts it first', () => {
    const { THEMES, getTheme, isThemeId } = createThemeRegistry(appDefault)

    expect(THEMES[0]).toBe(appDefault)
    expect(THEMES).toHaveLength(43)
    expect(PRESET_THEMES).toHaveLength(42)
    expect(getTheme('default')).toBe(appDefault)
    expect(getTheme('vercel')?.name).toBe('vercel')
    expect(getTheme('nope')).toBeUndefined()
    expect(isThemeId('claude')).toBe(true)
    expect(isThemeId('default')).toBe(true)
    expect(isThemeId('nope')).toBe(false)
    expect(isThemeId('')).toBe(false)
    expect(isThemeId(null)).toBe(false)
  })

  it('resolves the appearance setting', () => {
    expect(['light', 'dark', 'system'].every(isThemeAppearanceSetting)).toBe(true)
    expect(isThemeAppearanceSetting('sepia')).toBe(false)
    expect(isThemeAppearanceSetting(null)).toBe(false)
    expect(resolveThemeAppearance('system', true)).toBe('dark')
    expect(resolveThemeAppearance('system', false)).toBe('light')
    expect(resolveThemeAppearance('light', true)).toBe('light')
    expect(resolveThemeAppearance('dark', false)).toBe('dark')
  })
})
