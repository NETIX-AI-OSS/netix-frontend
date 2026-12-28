export type ThemeAppearance = 'light' | 'dark'
export type ThemeAppearanceSetting = ThemeAppearance | 'system'

export type ThemeCssVars = {
  theme?: Record<string, string>
  light?: Record<string, string>
  dark?: Record<string, string>
}

export type ThemeDefinition = {
  name: string
  title?: string
  description?: string
  css?: Record<string, unknown>
  cssVars?: ThemeCssVars
}

export type ThemeRegistry = {
  THEMES: ThemeDefinition[]
  getTheme: (name: string) => ThemeDefinition | undefined
  isThemeId: (value: string | null) => value is string
}

export declare const PRESET_THEMES: readonly ThemeDefinition[]
export declare function createThemeRegistry(defaultTheme: ThemeDefinition): ThemeRegistry
export declare function isThemeAppearanceSetting(
  value: string | null,
): value is ThemeAppearanceSetting
export declare function resolveThemeAppearance(
  appearance: ThemeAppearanceSetting,
  prefersDark: boolean,
): ThemeAppearance
