const root = document.documentElement

const run = async () => {
  vi.resetModules()
  // @ts-expect-error the pre-paint guard is a plain classic script, not a typed module
  await import('./theme-init.js')
}

const mockMatchMedia = (matches: boolean) =>
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches })),
  )

beforeEach(() => {
  root.className = ''
  root.style.colorScheme = ''
  root.removeAttribute('data-style')
  delete root.dataset.themeKey
  delete root.dataset.defaultTheme
  delete root.dataset.styleKey
  delete root.dataset.defaultStyle
  localStorage.clear()
  mockMatchMedia(false)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it.each([
  ['stored dark', { 'netix-theme': 'dark' }, {}, false, 'dark'],
  ['explicit light over dark OS', { 'netix-theme': 'light' }, {}, true, 'light'],
  ['dark OS when nothing stored', {}, {}, true, 'dark'],
  ['light OS for stored system', { 'netix-theme': 'system' }, {}, false, 'light'],
  [
    'custom data-theme-key',
    { 'app-theme': 'dark', 'netix-theme': 'light' },
    { themeKey: 'app-theme' },
    false,
    'dark',
  ],
  ['data-default-theme fallback', {}, { defaultTheme: 'dark' }, false, 'dark'],
] as const)('resolves theme for %s', async (_label, storage, dataset, prefersDark, expected) => {
  for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v)
  Object.assign(root.dataset, dataset)
  mockMatchMedia(prefersDark)
  await run()
  expect(root.classList.contains(expected)).toBe(true)
  expect(root.style.colorScheme).toBe(expected)
})

it.each([
  ['default nova', {}, {}, 'nova'],
  ['stored style', { 'netix-style': 'rhea' }, {}, 'rhea'],
  [
    'custom data-style-key',
    { 'app-style': 'rhea', 'netix-style': 'nova' },
    { styleKey: 'app-style' },
    'rhea',
  ],
  ['data-default-style fallback', {}, { defaultStyle: 'rhea' }, 'rhea'],
] as const)('resolves style for %s', async (_label, storage, dataset, expected) => {
  for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v)
  Object.assign(root.dataset, dataset)
  await run()
  expect(root.getAttribute('data-style')).toBe(expected)
})

it('stays resilient when storage or matchMedia throws', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  await run()
  expect(root.className).toBe('')
  expect(root.getAttribute('data-style')).toBeNull()

  vi.restoreAllMocks()
  vi.stubGlobal('matchMedia', undefined)
  localStorage.setItem('netix-style', 'rhea')
  await run()
  expect(root.className).toBe('')
  expect(root.getAttribute('data-style')).toBe('rhea')
})

it('exports the script source as an inline snippet', async () => {
  const { themeInitSnippet } = await import('./index')
  const { readFileSync } = await import('node:fs')
  const source = readFileSync('src/tokens/theme-init.js', 'utf8')
  expect(themeInitSnippet).toBe(source)
})
