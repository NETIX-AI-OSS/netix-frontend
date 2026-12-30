import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import {
  STYLE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  ThemeProvider,
  type ThemeProviderProps,
  useTheme,
} from './index'
import { datasetDefaults } from './theme-provider'

const listeners = new Set<(event: MediaQueryListEvent) => void>()

/** matchMedia stub whose "change" event we can fire from a test. */
const stubMatchMedia = (matches: boolean) =>
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches,
      addEventListener: (_: string, handler: (event: MediaQueryListEvent) => void) =>
        listeners.add(handler),
      removeEventListener: (_: string, handler: (event: MediaQueryListEvent) => void) =>
        listeners.delete(handler),
    })),
  )

const Probe = () => {
  const { theme, resolvedTheme, setTheme, style, setStyle } = useTheme()
  return (
    <>
      <span data-testid="state">{`${theme}/${resolvedTheme}`}</span>
      <span data-testid="style">{style}</span>
      <button onClick={() => setTheme('dark')}>dark</button>
      <button onClick={() => setTheme('system')}>system</button>
      <button onClick={() => setStyle('rhea')}>rhea</button>
    </>
  )
}

const setup = (props: Partial<ThemeProviderProps> = {}) =>
  render(
    <ThemeProvider {...props}>
      <Probe />
    </ThemeProvider>,
  )

const state = () => screen.getByTestId('state').textContent
const style = () => screen.getByTestId('style').textContent
const root = document.documentElement

beforeEach(() => {
  listeners.clear()
  localStorage.clear()
  root.className = ''
  root.style.colorScheme = ''
  root.removeAttribute('data-style')
  delete root.dataset.themeKey
  delete root.dataset.defaultTheme
  delete root.dataset.styleKey
  delete root.dataset.defaultStyle
  stubMatchMedia(false)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('follows the OS by default and applies the class, color-scheme, and default style', () => {
  stubMatchMedia(true)
  setup()
  expect(state()).toBe('system/dark')
  expect(root.classList.contains('dark')).toBe(true)
  expect(root.style.colorScheme).toBe('dark')
  expect(style()).toBe('nova')
  expect(root.getAttribute('data-style')).toBe('nova')
})

it('restores stored theme over defaultTheme and honors defaultTheme when empty', () => {
  localStorage.setItem(THEME_STORAGE_KEY, 'dark')
  const { unmount } = setup({ defaultTheme: 'light' })
  expect(state()).toBe('dark/dark')

  unmount()
  localStorage.clear()
  setup({ defaultTheme: 'light' })
  expect(state()).toBe('light/light')
})

it('reads defaults from the <html> dataset and lets explicit props override them', async () => {
  root.dataset.themeKey = 'acme-theme'
  root.dataset.defaultTheme = 'dark'
  root.dataset.styleKey = 'acme-style'
  root.dataset.defaultStyle = 'rhea'
  localStorage.setItem('acme-theme', 'light')

  const first = setup()
  expect(state()).toBe('light/light')
  expect(style()).toBe('rhea')
  first.unmount()

  localStorage.clear()
  const second = setup()
  expect(state()).toBe('dark/dark')
  second.unmount()

  setup({ defaultTheme: 'light', storageKey: 'prop-theme', defaultStyle: 'nova' })
  expect(state()).toBe('light/light')
  expect(style()).toBe('nova')
  await userEvent.setup({ delay: null }).click(screen.getByRole('button', { name: 'dark' }))
  expect(localStorage.getItem('prop-theme')).toBe('dark')
  expect(localStorage.getItem('acme-theme')).toBeNull()
})

it('falls back to the fleet defaults without a document', () => {
  const realDocument = document
  vi.stubGlobal('document', undefined)
  const defaults = datasetDefaults()
  vi.stubGlobal('document', realDocument)
  expect(defaults).toEqual({
    storageKey: THEME_STORAGE_KEY,
    defaultTheme: 'system',
    styleStorageKey: STYLE_STORAGE_KEY,
    defaultStyle: 'nova',
  })
})

it.each([
  ['theme (default key)', {}, 'dark', THEME_STORAGE_KEY, 'dark', null],
  [
    'theme (custom key)',
    { storageKey: 'app-theme' },
    'dark',
    'app-theme',
    'dark',
    THEME_STORAGE_KEY,
  ],
  ['style (default key)', {}, 'rhea', STYLE_STORAGE_KEY, 'rhea', null],
  [
    'style (custom key)',
    { styleStorageKey: 'app-style' },
    'rhea',
    'app-style',
    'rhea',
    STYLE_STORAGE_KEY,
  ],
] as const)(
  'persists %s and updates document attributes',
  async (_label, props, button, expectedKey, expectedVal, untouchedKey) => {
    setup(props)
    await userEvent.setup({ delay: null }).click(screen.getByRole('button', { name: button }))
    expect(localStorage.getItem(expectedKey)).toBe(expectedVal)
    if (untouchedKey) expect(localStorage.getItem(untouchedKey)).toBeNull()
    if (button === 'dark') {
      expect(state()).toBe('dark/dark')
      expect(root.classList.contains('light')).toBe(false)
    } else {
      expect(style()).toBe('rhea')
      expect(root.getAttribute('data-style')).toBe('rhea')
    }
  },
)

it('tracks a live OS change only while following system and drops the listener on unmount', async () => {
  const { unmount } = setup()
  expect(listeners.size).toBe(1)
  expect(state()).toBe('system/light')
  act(() => listeners.forEach((handler) => handler({ matches: true } as MediaQueryListEvent)))
  expect(state()).toBe('system/dark')

  await userEvent.setup({ delay: null }).click(screen.getByRole('button', { name: 'dark' }))
  act(() => listeners.forEach((handler) => handler({ matches: false } as MediaQueryListEvent)))
  expect(state()).toBe('dark/dark')

  unmount()
  expect(listeners.size).toBe(0)
})

it('still applies choices when storage reads or writes throw', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  setup({ defaultTheme: 'light' })
  expect(state()).toBe('light/light')
  await userEvent.setup({ delay: null }).click(screen.getByRole('button', { name: 'dark' }))
  expect(state()).toBe('dark/dark')
})

it('degrades to light where matchMedia is missing', () => {
  vi.stubGlobal('matchMedia', undefined)
  setup()
  expect(state()).toBe('system/light')
  expect(listeners.size).toBe(0)
})

it('returns the inert defaults outside a provider for both theme and style', () => {
  render(<Probe />)
  expect(state()).toBe('system/light')
  expect(style()).toBe('nova')
  expect(() => screen.getByRole('button', { name: 'dark' }).click()).not.toThrow()
  expect(() => screen.getByRole('button', { name: 'rhea' }).click()).not.toThrow()
})

it('restores a valid stored style independently of theme and ignores invalid stored styles', async () => {
  localStorage.setItem(STYLE_STORAGE_KEY, 'rhea')
  const first = setup({ defaultTheme: 'light' })
  expect(style()).toBe('rhea')
  await userEvent.setup({ delay: null }).click(screen.getByRole('button', { name: 'dark' }))
  expect(style()).toBe('rhea')
  expect(state()).toBe('dark/dark')
  first.unmount()

  localStorage.setItem(STYLE_STORAGE_KEY, 'not-a-style')
  setup()
  expect(style()).toBe('nova')
})
