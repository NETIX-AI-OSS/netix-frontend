// @vitest-environment node
import { createInstance, type i18n as I18nInstance, type Resource } from 'i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createOrganizationLocale,
  type EffectiveLocale,
  type LocaleAsyncStorage,
  type LocaleIdentity,
  localeIdentity,
  type LocaleRuntimeLike,
  type LocaleTranslations,
} from './organization-locale'

const PENDING = 'organization-locale:pending-language:v1:7:9'

const deferred = <T = void>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const effective = (
  language: string,
  translations: LocaleTranslations = { hello: language },
): EffectiveLocale => ({
  application: 'app',
  requested_language: language,
  resolved_language: language,
  available_languages: ['en', 'ar'],
  revision: '1',
  translations,
})

const makeStorage = (initial: Record<string, string> = {}) => {
  const store = new Map(Object.entries(initial))
  const storage: LocaleAsyncStorage = {
    getItem: (key) => Promise.resolve(store.get(key) ?? null),
    setItem: (key, value) => Promise.resolve(void store.set(key, value)),
    removeItem: (key) => Promise.resolve(void store.delete(key)),
  }
  return { storage, store }
}

const makeI18n = () => {
  const i18n = {
    changeLanguage: vi.fn(() => Promise.resolve()),
    getResourceBundle: vi.fn(),
    removeResourceBundle: vi.fn(),
    addResourceBundle: vi.fn(),
  }
  return { i18n, instance: i18n as unknown as I18nInstance }
}

const makeRuntime = (overrides: Partial<LocaleRuntimeLike> = {}) => ({
  setActiveIdentity: vi.fn(),
  hydrate: vi.fn(() => Promise.resolve(null)),
  refreshEffective: vi.fn((_identity: LocaleIdentity, language: string) =>
    Promise.resolve({ locale: effective(language) }),
  ),
  setPreferredLanguage: vi.fn(() => Promise.resolve(true)),
  reconcilePendingLanguage: vi.fn(() => Promise.resolve(false)),
  ...overrides,
})

const user = { user_id: 7, organization_id: 9, preferred_language: 'es' }

type Setup = {
  initial?: Record<string, string>
  runtime?: ReturnType<typeof makeRuntime>
  apiBaseUrl?: string | null
  healthGate?: boolean
}

const setup = ({
  initial,
  runtime = makeRuntime(),
  apiBaseUrl = 'https://um/',
  healthGate,
}: Setup = {}) => {
  const { storage, store } = makeStorage(initial)
  const { i18n, instance } = makeI18n()
  const createRuntime = vi.fn(() => runtime as LocaleRuntimeLike)
  let baseUrl = apiBaseUrl
  const locale = createOrganizationLocale({
    i18n: instance,
    storage,
    createRuntime,
    getApiBaseUrl: () => baseUrl,
    healthGate,
  })
  return {
    locale,
    store,
    i18n,
    runtime,
    createRuntime,
    setBaseUrl: (value: string | null) => {
      baseUrl = value
    },
  }
}

const defaultResources = (): Resource => ({
  en: {
    translation: { hello: 'Hello', copilot: { title: 'Copilot' }, _common: { close: 'Close' } },
  },
  ar: { translation: { hello: 'مرحبا', copilot: { title: 'مساعد' } } },
  ru: { translation: { hello: 'Здравствуйте', copilot: { title: 'Помощник' } } },
  fr: { translation: { hello: 'Bonjour', _common: { close: 'Fermer' } } },
  de: { translation: { hello: 'Hallo' } },
})

const setupReal = async ({
  runtime = makeRuntime(),
  initial,
  healthGate = false,
}: {
  runtime?: ReturnType<typeof makeRuntime>
  initial?: Record<string, string>
  healthGate?: boolean
} = {}) => {
  const i18n = createInstance()
  await i18n.init({ resources: defaultResources(), lng: 'en', fallbackLng: 'en' })
  const { storage, store } = makeStorage(initial)
  const locale = createOrganizationLocale({
    i18n,
    storage,
    createRuntime: () => runtime,
    getApiBaseUrl: () => 'https://um',
    healthGate,
  })
  return { i18n, locale, storage, store, runtime }
}

describe('localeIdentity', () => {
  it('prefers the explicit ids and accepts the aliases', () => {
    expect(localeIdentity({ user_id: 1, organization_id: 2 })).toEqual({
      userId: 1,
      organizationId: 2,
    })
    expect(localeIdentity({ id: 3, organization: 4 })).toEqual({ userId: 3, organizationId: 4 })
  })

  it('returns null when either half is missing', () => {
    expect(localeIdentity(null)).toBeNull()
    expect(localeIdentity(undefined)).toBeNull()
    expect(localeIdentity({ user_id: 1 })).toBeNull()
    expect(localeIdentity({ organization_id: 2 })).toBeNull()
  })
})

describe('getLocaleRuntime', () => {
  it('trims trailing slashes and caches per origin', () => {
    const { locale, createRuntime, runtime } = setup()
    expect(locale.getLocaleRuntime()).toBe(runtime)
    expect(locale.getLocaleRuntime()).toBe(runtime)
    expect(createRuntime).toHaveBeenCalledTimes(1)
    expect(createRuntime).toHaveBeenCalledWith('https://um')
  })

  it('rebuilds when the origin changes', () => {
    const { locale, createRuntime, setBaseUrl } = setup()
    locale.getLocaleRuntime()
    setBaseUrl('https://other')
    locale.getLocaleRuntime()
    expect(createRuntime).toHaveBeenCalledTimes(2)
  })

  it('returns null without a base url', () => {
    const { locale, createRuntime, setBaseUrl } = setup({ apiBaseUrl: null })
    expect(locale.getLocaleRuntime()).toBeNull()
    setBaseUrl('')
    expect(locale.getLocaleRuntime()).toBeNull()
    expect(createRuntime).not.toHaveBeenCalled()
  })
})

describe('bundled language', () => {
  it('applies the stored language and persists it', async () => {
    const { locale, store, i18n } = setup({ initial: { language: 'ar' } })
    await expect(locale.hydrateBundledLanguage()).resolves.toBe('ar')
    expect(i18n.changeLanguage).toHaveBeenCalledWith('ar')
    expect(store.get('language')).toBe('ar')
  })

  it('falls back to the default language', async () => {
    const { locale } = setup()
    await expect(locale.hydrateBundledLanguage()).resolves.toBe('en')
  })

  it('applyLanguage persists the preference', async () => {
    const { locale, store } = setup()
    await locale.applyLanguage('es')
    expect(store.get('language')).toBe('es')
  })
})

describe('applyEffectiveLocale', () => {
  it('merges the server catalogue over the bundle and switches language without persisting', async () => {
    const { locale, store, i18n } = setup()
    await locale.applyEffectiveLocale(effective('ar'))
    expect(i18n.removeResourceBundle).toHaveBeenCalledWith('ar', 'translation')
    expect(i18n.addResourceBundle).toHaveBeenLastCalledWith(
      'ar',
      'translation',
      { hello: 'ar' },
      true,
      true,
    )
    expect(store.has('language')).toBe(false)
  })

  describe('against a real i18next instance', () => {
    it('keeps bundled keys the server catalogue lacks and lets server values win', async () => {
      const { i18n, locale } = await setupReal()
      await locale.applyEffectiveLocale(effective('en', { hello: 'Hi' }))
      expect(i18n.t('hello')).toBe('Hi')
      expect(i18n.t('copilot.title')).toBe('Copilot')
    })

    it('reverts a key the server dropped on refresh to its bundled value', async () => {
      const { i18n, locale } = await setupReal()
      await locale.applyEffectiveLocale(effective('en', { hello: 'Hi', extra: 'Extra' }))
      await locale.applyEffectiveLocale(effective('en', { copilot: { title: 'Assistant' } }))
      expect(i18n.t('hello')).toBe('Hello')
      expect(i18n.t('copilot.title')).toBe('Assistant')
      expect(i18n.exists('extra')).toBe(false)
    })

    it('restores bundled text for the previous language when applying another', async () => {
      const { i18n, locale } = await setupReal()
      await locale.applyEffectiveLocale(effective('ar', { hello: 'أهلا' }))
      await locale.applyEffectiveLocale(effective('en', { hello: 'Hi' }))
      expect(i18n.getResourceBundle('ar', 'translation')).toEqual({
        hello: 'مرحبا',
        copilot: { title: 'مساعد' },
      })
      expect(i18n.getResourceBundle('en', 'translation')).toMatchObject({
        hello: 'Hi',
        copilot: { title: 'Copilot' },
      })
    })

    it('applies the cached catalogue then the refreshed one without leaking cached keys', async () => {
      const runtime = makeRuntime({
        hydrate: vi.fn(() =>
          Promise.resolve({ locale: effective('en', { hello: 'Cached', stale: 'x' }) }),
        ),
        refreshEffective: vi.fn(() =>
          Promise.resolve({ locale: effective('en', { hello: 'Fresh' }) }),
        ),
      })
      const { i18n, locale } = await setupReal({ runtime })
      await locale.refreshOrganizationLocale(user, 'en')
      expect(i18n.t('hello')).toBe('Fresh')
      expect(i18n.t('copilot.title')).toBe('Copilot')
      expect(i18n.exists('stale')).toBe(false)
    })

    it('uses the exact locale cache when a new preference cannot sync', async () => {
      const runtime = makeRuntime({
        hydrate: vi.fn(async (_identity, language) =>
          language === 'ru' ? { locale: effective('ru', { hello: 'Cached Russian' }) } : null,
        ),
        setPreferredLanguage: vi.fn(async () => false),
      })
      const { i18n, locale } = await setupReal({ runtime })
      await locale.refreshOrganizationLocale(user, 'en')
      await locale.changeOrganizationLanguage('ru')

      expect(i18n.language).toBe('ru')
      expect(i18n.t('hello')).toBe('Cached Russian')
      expect(runtime.refreshEffective).not.toHaveBeenCalledWith(expect.anything(), 'ru')
    })

    it('falls back to the bundled catalog after an earlier server overlay is retired', async () => {
      const { i18n, locale } = await setupReal()
      await locale.applyEffectiveLocale(
        effective('en', { hello: 'English override', stale: 'old terminology' }),
      )
      await locale.applyEffectiveLocale(
        effective('ru', { hello: 'Russian override', stale: 'old translation' }),
      )
      await locale.applyEffectiveLocale(effective('ru', { hello: 'New Russian override' }))

      expect(i18n.t('hello')).toBe('New Russian override')
      expect(i18n.exists('stale')).toBe(false)
      expect(i18n.getResource('en', 'translation', 'hello')).toBe('Hello')
    })

    it('keeps a bundled language when cached and live server catalogs resolve a different language', async () => {
      const fallback = {
        ...effective('en', { hello: 'English override' }),
        requested_language: 'RU_ru',
      }
      const { i18n, locale } = await setupReal({
        runtime: makeRuntime({
          hydrate: vi.fn(async () => ({ locale: fallback })),
          refreshEffective: vi.fn(async () => ({ locale: fallback })),
        }),
      })
      await locale.applyEffectiveLocale(effective('ru', { hello: 'Old Russian override' }))
      await locale.refreshOrganizationLocale(user, 'ru')
      expect(i18n.resolvedLanguage).toBe('ru')
      expect(i18n.t('hello')).toBe('Здравствуйте')
      expect(i18n.getResource('en', 'translation', 'hello')).toBe('Hello')
    })

    it('still honors the server fallback if the requested language was never bundled', async () => {
      const { i18n, locale } = await setupReal()
      await locale.applyEffectiveLocale(effective('it', { hello: 'Ciao' }))
      await locale.applyEffectiveLocale({
        ...effective('en', { hello: 'English override' }),
        requested_language: 'it',
      })
      expect(i18n.resolvedLanguage).toBe('en')
      expect(i18n.t('hello')).toBe('English override')
    })

    it('applies a server catalog resolved to the requested region’s base language', async () => {
      const { i18n, locale } = await setupReal()
      await locale.applyEffectiveLocale({
        ...effective('ru', { hello: 'Привет' }),
        requested_language: 'ru-RU',
      })
      expect(i18n.resolvedLanguage).toBe('ru')
      expect(i18n.t('hello')).toBe('Привет')
    })
  })
})

describe('refreshOrganizationLocale', () => {
  it('returns null without an identity or a runtime', async () => {
    const { locale } = setup()
    await expect(locale.refreshOrganizationLocale({ user_id: 7 })).resolves.toBeNull()

    const offline = setup({ apiBaseUrl: null })
    await expect(offline.locale.refreshOrganizationLocale(user)).resolves.toBeNull()
  })

  it('applies the cached catalog then the refreshed one and clears the pending key', async () => {
    const runtime = makeRuntime({
      hydrate: vi.fn(() => Promise.resolve({ locale: effective('ar') })),
      reconcilePendingLanguage: vi.fn(() => Promise.resolve(true)),
    })
    const { locale, i18n, store } = setup({ initial: { [PENDING]: 'ar' }, runtime })
    await expect(locale.refreshOrganizationLocale(user)).resolves.toEqual(effective('ar'))
    expect(runtime.setActiveIdentity).toHaveBeenCalledWith({ userId: 7, organizationId: 9 })
    expect(i18n.removeResourceBundle).toHaveBeenCalledTimes(2)
    expect(store.has(PENDING)).toBe(false)
  })

  it('keeps the pending key when reconciliation is still pending', async () => {
    const { locale, store } = setup({ initial: { [PENDING]: 'ar' } })
    await locale.refreshOrganizationLocale(user)
    expect(store.get(PENDING)).toBe('ar')
  })

  it.each<
    [
      string,
      Record<string, string>,
      Parameters<ReturnType<typeof setup>['locale']['refreshOrganizationLocale']>[0],
      string,
    ]
  >([
    ['pending over everything', { [PENDING]: 'ar', language: 'es' }, user, 'ar'],
    [
      'preferred over org default and stored',
      { language: 'ar' },
      { ...user, preferred_language: 'en', organization_default_language: 'es' },
      'en',
    ],
    [
      'org default over stored',
      { language: 'ar' },
      { user_id: 7, organization_id: 9, organization_default_language: 'es' },
      'es',
    ],
    ['stored over default', { language: 'ar' }, { user_id: 7, organization_id: 9 }, 'ar'],
    ['default fallback', {}, { user_id: 7, organization_id: 9 }, 'en'],
  ])('resolves boot language by precedence: %s', async (_label, initial, account, expected) => {
    const { locale, runtime } = setup({ initial })
    await locale.refreshOrganizationLocale(account)
    expect(runtime.refreshEffective).toHaveBeenCalledWith(expect.anything(), expected)
  })

  it('honours an explicitly requested language', async () => {
    const { locale, runtime } = setup({ initial: { [PENDING]: 'ar' } })
    await locale.refreshOrganizationLocale(user, 'es')
    expect(runtime.refreshEffective).toHaveBeenCalledWith(expect.anything(), 'es')
  })
})

describe('identity races', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const slow = <T>(value: T, ms: number) =>
    new Promise<T>((resolve) => setTimeout(() => resolve(value), ms))

  it('drops cached and refreshed catalogs once another identity takes over', async () => {
    const runtime = makeRuntime({
      hydrate: vi.fn((_identity: LocaleIdentity, language: string) =>
        slow({ locale: effective(language) }, 10),
      ),
      refreshEffective: vi.fn((_identity: LocaleIdentity, language: string) =>
        slow({ locale: effective(language) }, 20),
      ),
    })
    const { locale, i18n } = setup({ runtime })
    const first = locale.refreshOrganizationLocale(user, 'ar')
    const second = locale.refreshOrganizationLocale(
      { user_id: 8, organization_id: 9, preferred_language: 'es' },
      'es',
    )
    await vi.advanceTimersByTimeAsync(60)
    await Promise.all([first, second])
    const applied = i18n.removeResourceBundle.mock.calls.map((call) => call[0])
    expect(applied).toEqual(['es', 'es'])
  })

  it('drops results after the active identity is cleared', async () => {
    const runtime = makeRuntime({
      refreshEffective: vi.fn((_identity: LocaleIdentity, language: string) =>
        slow({ locale: effective(language) }, 20),
      ),
    })
    const { locale, i18n } = setup({ runtime })
    const pendingRefresh = locale.refreshOrganizationLocale(user, 'ar')
    locale.clearActiveIdentity()
    await vi.advanceTimersByTimeAsync(60)
    await pendingRefresh
    expect(i18n.addResourceBundle).not.toHaveBeenCalled()
    expect(runtime.setActiveIdentity).toHaveBeenLastCalledWith(null)
  })

  it('clearActiveIdentity is safe without a runtime', () => {
    const { locale } = setup({ apiBaseUrl: null })
    expect(() => locale.clearActiveIdentity()).not.toThrow()
  })

  it('skips the post-change refresh when the identity moved on', async () => {
    const runtime = makeRuntime({
      refreshEffective: vi.fn((_identity: LocaleIdentity, language: string) =>
        slow({ locale: effective(language) }, 20),
      ),
      setPreferredLanguage: vi.fn(() => slow(true, 5)),
    })
    const { locale } = setup({ runtime })
    const boot = locale.refreshOrganizationLocale(user, 'ar')
    await vi.advanceTimersByTimeAsync(60)
    await boot
    const change = locale.changeOrganizationLanguage('es')
    locale.clearActiveIdentity()
    await vi.advanceTimersByTimeAsync(60)
    await change
    expect(runtime.refreshEffective).toHaveBeenCalledTimes(1)
    expect(runtime.setPreferredLanguage).not.toHaveBeenCalled()
  })
})

describe('changeOrganizationLanguage', () => {
  it('applies the language and returns when no identity is active', async () => {
    const { locale, store, runtime } = setup()
    await locale.changeOrganizationLanguage('ar')
    expect(store.get('language')).toBe('ar')
    expect(store.has(PENDING)).toBe(false)
    expect(runtime.setPreferredLanguage).not.toHaveBeenCalled()
  })

  it('returns when the runtime is unavailable but keeps the pending preference', async () => {
    const { locale, store, setBaseUrl, runtime } = setup()
    await locale.refreshOrganizationLocale(user, 'ar')
    setBaseUrl(null)
    await locale.changeOrganizationLanguage('es')
    expect(store.get(PENDING)).toBe('es')
    expect(runtime.setPreferredLanguage).not.toHaveBeenCalled()
  })

  it('clears the pending key and re-applies the refreshed catalog once synchronized', async () => {
    const { locale, store, i18n, runtime } = setup()
    await locale.refreshOrganizationLocale(user, 'ar')
    i18n.addResourceBundle.mockClear()
    await locale.changeOrganizationLanguage('es')
    expect(runtime.setPreferredLanguage).toHaveBeenCalledWith(
      { userId: 7, organizationId: 9 },
      'es',
    )
    expect(store.has(PENDING)).toBe(false)
    expect(i18n.addResourceBundle).toHaveBeenCalledWith(
      'es',
      'translation',
      { hello: 'es' },
      true,
      true,
    )
  })

  it('keeps the pending preference when the server rejects the sync', async () => {
    const runtime = makeRuntime({ setPreferredLanguage: vi.fn(() => Promise.resolve(false)) })
    const { locale, store } = setup({ runtime })
    await locale.refreshOrganizationLocale(user, 'ar')
    await locale.changeOrganizationLanguage('es')
    expect(store.get(PENDING)).toBe('es')
    expect(runtime.refreshEffective).toHaveBeenCalledTimes(1)
  })

  it('swallows a failing post-sync refresh', async () => {
    let calls = 0
    const runtime = makeRuntime({
      refreshEffective: vi.fn((_identity: LocaleIdentity, language: string) => {
        calls += 1
        return calls > 1
          ? Promise.reject(new Error('offline'))
          : Promise.resolve({ locale: effective(language) })
      }),
    })
    const { locale } = setup({ runtime })
    await locale.refreshOrganizationLocale(user, 'ar')
    await expect(locale.changeOrganizationLanguage('es')).resolves.toBeUndefined()
  })
})

describe('configuration overrides', () => {
  it('honours languageKey, namespace, pendingKeyPrefix and defaultLanguage', async () => {
    const { storage, store } = makeStorage()
    const { i18n, instance } = makeI18n()
    const runtime = makeRuntime({ reconcilePendingLanguage: vi.fn(() => Promise.resolve(true)) })
    const locale = createOrganizationLocale({
      i18n: instance,
      storage,
      createRuntime: () => runtime,
      getApiBaseUrl: () => 'https://um',
      languageKey: 'app:lang',
      namespace: 'common',
      pendingKeyPrefix: 'pending',
      defaultLanguage: 'ar',
    })
    await expect(locale.hydrateBundledLanguage()).resolves.toBe('ar')
    expect(store.get('app:lang')).toBe('ar')
    await locale.refreshOrganizationLocale({ user_id: 7, organization_id: 9 })
    expect(i18n.addResourceBundle).toHaveBeenLastCalledWith(
      'ar',
      'common',
      { hello: 'ar' },
      true,
      true,
    )
    await locale.changeOrganizationLanguage('es')
    expect(runtime.setPreferredLanguage).toHaveBeenCalled()
    expect([...store.keys()]).toContain('app:lang')
  })

  it('encodes identity parts into the pending key', async () => {
    const runtime = makeRuntime({ setPreferredLanguage: vi.fn(() => Promise.resolve(false)) })
    const { locale, store } = setup({ runtime })
    await locale.refreshOrganizationLocale({ user_id: 'a/b', organization_id: 'c d' }, 'ar')
    await locale.changeOrganizationLanguage('es')
    expect([...store.keys()]).toContain('organization-locale:pending-language:v1:a%2Fb:c%20d')
  })
})

describe('healthGate', () => {
  it('skips the refresh when checkHealth reports unhealthy', async () => {
    const runtime = makeRuntime({ checkHealth: vi.fn(() => Promise.resolve(false)) })
    const { locale } = setup({ runtime, healthGate: true })

    expect(await locale.refreshOrganizationLocale(user)).toBeNull()
    expect(runtime.hydrate).toHaveBeenCalledTimes(1)
    expect(runtime.refreshEffective).not.toHaveBeenCalled()
  })

  it('treats a throwing checkHealth as unhealthy', async () => {
    const runtime = makeRuntime({ checkHealth: vi.fn(() => Promise.reject(new Error('down'))) })
    const { locale } = setup({ runtime, healthGate: true })

    expect(await locale.refreshOrganizationLocale(user)).toBeNull()
    expect(runtime.refreshEffective).not.toHaveBeenCalled()
  })

  it('proceeds when healthy, when the runtime has no checkHealth, or when the gate is off', async () => {
    const healthy = makeRuntime({ checkHealth: vi.fn(() => Promise.resolve(true)) })
    expect(
      await setup({ runtime: healthy, healthGate: true }).locale.refreshOrganizationLocale(user),
    ).not.toBeNull()

    expect(await setup({ healthGate: true }).locale.refreshOrganizationLocale(user)).not.toBeNull()

    const unhealthy = makeRuntime({ checkHealth: vi.fn(() => Promise.resolve(false)) })
    expect(
      await setup({ runtime: unhealthy }).locale.refreshOrganizationLocale(user),
    ).not.toBeNull()
    expect(unhealthy.checkHealth).not.toHaveBeenCalled()
  })
})

describe('request generations and offline tenant isolation', () => {
  it('drops an older same-identity response after a newer explicit language choice', async () => {
    const old = deferred<{ locale: EffectiveLocale }>()
    const runtime = makeRuntime({
      refreshEffective: vi.fn((_id, language) =>
        language === 'en' ? old.promise : Promise.resolve({ locale: effective(language) }),
      ),
    })
    const { i18n, locale } = await setupReal({ runtime, initial: { language: 'en' } })
    const first = locale.refreshOrganizationLocale(user, 'en')
    await vi.waitFor(() =>
      expect(runtime.refreshEffective).toHaveBeenCalledWith(expect.anything(), 'en'),
    )
    await locale.changeOrganizationLanguage('fr')
    old.resolve({ locale: effective('en') })
    expect(await first).toBeNull()
    expect(i18n.language).toBe('fr')
    expect(i18n.t('hello')).toBe('fr')
  })

  it('keeps the newer explicit choice when an older preference refresh completes last', async () => {
    const delayed = deferred<{ locale: EffectiveLocale }>()
    const runtime = makeRuntime({
      refreshEffective: vi.fn((_id, language) =>
        language === 'fr' ? delayed.promise : Promise.resolve({ locale: effective(language) }),
      ),
    })
    const { locale, i18n } = setup({ runtime })
    await locale.refreshOrganizationLocale(user, 'en')
    const firstChoice = locale.changeOrganizationLanguage('fr')
    await vi.waitFor(() =>
      expect(runtime.refreshEffective).toHaveBeenCalledWith(expect.anything(), 'fr'),
    )
    await locale.changeOrganizationLanguage('en')
    delayed.resolve({ locale: effective('fr') })
    await firstChoice
    expect(i18n.changeLanguage).toHaveBeenLastCalledWith('en')
  })

  it('restores every touched tenant catalog synchronously before unhealthy identity work', async () => {
    const runtime = makeRuntime({ checkHealth: vi.fn(async () => false) })
    const { i18n, locale } = await setupReal({
      runtime,
      initial: { language: 'en' },
      healthGate: true,
    })
    await locale.applyEffectiveLocale(
      effective('en', {
        hello: 'Tenant A',
        _common: { close: 'Tenant A close' },
        privateLabel: 'A only',
      }),
    )
    await locale.applyEffectiveLocale(effective('fr', { hello: 'Locataire A' }))
    const switched = locale.refreshOrganizationLocale({
      user_id: 8,
      organization_id: 10,
      preferred_language: 'en',
    })
    expect(i18n.getResource('en', 'translation', 'hello')).toBe('Hello')
    expect(i18n.getResource('en', 'translation', '_common.close')).toBe('Close')
    expect(i18n.getResource('fr', 'translation', 'hello')).toBe('Bonjour')
    expect(i18n.getResource('en', 'translation', 'privateLabel')).toBeUndefined()
    await switched
    expect(i18n.language).toBe('en')
    locale.clearActiveIdentity()
    expect(i18n.t('hello')).toBe('Hello')
  })

  it('selects authoritative preference from bundled resources when health fails', async () => {
    const runtime = makeRuntime({ checkHealth: vi.fn(async () => false) })
    const { i18n, locale } = await setupReal({
      runtime,
      initial: { language: 'en' },
      healthGate: true,
    })
    expect(await locale.refreshOrganizationLocale({ ...user, preferred_language: 'fr' })).toBeNull()
    expect(i18n.language).toBe('fr')
    expect(i18n.t('hello')).toBe('Bonjour')
    expect(runtime.refreshEffective).not.toHaveBeenCalled()
  })

  it('hydrates terminology for the authoritative preference before checking health', async () => {
    const cached = effective('fr', { hello: 'Server-cached French' })
    const runtime = makeRuntime({
      checkHealth: vi.fn(async () => false),
      hydrate: vi.fn(async () => ({ locale: cached })),
    })
    const { i18n, locale } = await setupReal({
      runtime,
      initial: { language: 'en' },
      healthGate: true,
    })

    expect(await locale.refreshOrganizationLocale({ ...user, preferred_language: 'fr' })).toBeNull()
    expect(i18n.language).toBe('fr')
    expect(i18n.t('hello')).toBe('Server-cached French')
    expect(runtime.refreshEffective).not.toHaveBeenCalled()
  })
})

describe('storage races', () => {
  const gateWrite = (
    storage: LocaleAsyncStorage,
    store: Map<string, string>,
    matchKey: string,
    matchValue: string,
  ) => {
    const started = deferred()
    const release = deferred()
    storage.setItem = async (key, value) => {
      if (key === matchKey && value === matchValue) {
        started.resolve()
        await release.promise
      }
      store.set(key, value)
    }
    return { started: started.promise, release: release.resolve }
  }

  it('ignores a bundled-language read completed after another tenant selects its language', async () => {
    const runtime = makeRuntime({
      refreshEffective: vi.fn(async (_id, language) => ({
        locale: effective(language, { hello: `Tenant B ${language}` }),
      })),
    })
    const { i18n, storage, locale } = await setupReal({ runtime })
    const oldRead = deferred<string | null>()
    const readStarted = deferred()
    const original = storage.getItem
    let first = true
    storage.getItem = async (key) => {
      if (key === 'language' && first) {
        first = false
        readStarted.resolve()
        return oldRead.promise
      }
      return original(key)
    }
    const hydration = locale.hydrateBundledLanguage()
    await readStarted.promise
    locale.clearActiveIdentity()
    await locale.refreshOrganizationLocale({ user_id: 2, organization_id: 20 }, 'fr')
    oldRead.resolve('en')
    await hydration
    expect(i18n.resolvedLanguage).toBe('fr')
    expect(i18n.t('hello')).toBe('Tenant B fr')
  })

  it('keeps the newest rendered and persisted language when old writes finish late', async () => {
    const runtime = makeRuntime({ setPreferredLanguage: vi.fn(async () => false) })
    const { i18n, store, storage, locale } = await setupReal({ runtime })
    const gate = gateWrite(storage, store, 'language', 'fr')
    const first = locale.changeOrganizationLanguage('fr')
    await gate.started
    const superseded = locale.changeOrganizationLanguage('ar')
    const newest = locale.changeOrganizationLanguage('de')
    gate.release()
    await Promise.all([first, superseded, newest])
    expect(i18n.resolvedLanguage).toBe('de')
    expect(store.get('language')).toBe('de')
  })

  it('keeps the newest identity-scoped pending preference when old writes finish late', async () => {
    const runtime = makeRuntime({ setPreferredLanguage: vi.fn(async () => false) })
    const { i18n, store, storage, locale } = await setupReal({ runtime })
    await locale.refreshOrganizationLocale({ user_id: 2, organization_id: 20 }, 'en')
    const pendingKey = 'organization-locale:pending-language:v1:2:20'
    const gate = gateWrite(storage, store, pendingKey, 'fr')
    const first = locale.changeOrganizationLanguage('fr')
    await gate.started
    const newest = locale.changeOrganizationLanguage('de')
    gate.release()
    await Promise.all([first, newest])
    expect(i18n.resolvedLanguage).toBe('de')
    expect(store.get('language')).toBe('de')
    expect(store.get(pendingKey)).toBe('de')
  })

  it('allows a later preference after a failed storage write', async () => {
    const { i18n, store, storage, locale } = await setupReal()
    storage.setItem = async (key, value) => {
      if (value === 'fr') throw new Error('storage unavailable')
      store.set(key, value)
    }
    await expect(locale.changeOrganizationLanguage('fr')).rejects.toThrow('storage unavailable')
    await locale.changeOrganizationLanguage('de')
    expect(i18n.resolvedLanguage).toBe('de')
    expect(store.get('language')).toBe('de')
  })
})

describe('logout during asynchronous locale work', () => {
  it.each([
    'initial',
    'hydrate',
    'cached-render',
    'remote-render',
    'reconcile',
    'change-render',
    'change-cache',
    'change-cached-render',
    'preference',
    'pending-remove',
  ])('does not resume stale work after logout at %s', async (phase) => {
    let paused = false
    const gate = deferred()
    const suspend = async () => {
      paused = true
      await gate.promise
    }
    let enabled = false
    const tenantLocale = (language: string) =>
      effective(language, { hello: 'Tenant', extra: 'Private' })
    const runtime = makeRuntime({
      hydrate: vi.fn(async (_id, language) => {
        if (enabled && ['hydrate', 'change-cache'].includes(phase)) await suspend()
        return enabled &&
          ['hydrate', 'cached-render', 'change-cache', 'change-cached-render'].includes(phase)
          ? { locale: tenantLocale(language) }
          : null
      }),
      refreshEffective: vi.fn(async (_id, language) => ({ locale: tenantLocale(language) })),
      reconcilePendingLanguage: vi.fn(async () => {
        if (enabled && phase === 'reconcile') await suspend()
        return true
      }),
      setPreferredLanguage: vi.fn(async () => {
        if (enabled && phase === 'preference') await suspend()
        return true
      }),
    })
    const { i18n, storage, locale } = await setupReal({ runtime })
    const getItem = storage.getItem
    storage.getItem = async (key) => {
      if (enabled && phase === 'initial') await suspend()
      return getItem(key)
    }
    const removeItem = storage.removeItem
    storage.removeItem = async (key) => {
      if (enabled && phase === 'pending-remove') await suspend()
      return removeItem(key)
    }
    const isChoice = [
      'change-render',
      'change-cache',
      'change-cached-render',
      'preference',
      'pending-remove',
    ].includes(phase)
    if (isChoice) await locale.refreshOrganizationLocale(user, 'en')
    let renders = 0
    const changeLanguage = i18n.changeLanguage.bind(i18n)
    vi.spyOn(i18n, 'changeLanguage').mockImplementation(async (language, callback) => {
      const result = changeLanguage(language, callback)
      renders += 1
      if (
        enabled &&
        ((phase === 'change-render' && renders === 1) ||
          (['cached-render', 'remote-render', 'change-cached-render'].includes(phase) &&
            renders === 2))
      )
        await suspend()
      return result
    })
    enabled = true
    const work = isChoice
      ? locale.changeOrganizationLanguage('fr')
      : locale.refreshOrganizationLocale({ ...user, preferred_language: 'en' })
    await vi.waitFor(() => expect(paused).toBe(true))
    locale.clearActiveIdentity()
    gate.resolve()
    const result = await work
    if (!isChoice) expect(result).toBeNull()
    expect(i18n.getResource('en', 'translation', 'hello')).toBe('Hello')
    expect(i18n.getResource('en', 'translation', 'extra')).toBeUndefined()
    expect(i18n.getResource('fr', 'translation', 'hello')).toBe('Bonjour')
    expect(i18n.getResource('fr', 'translation', 'extra')).toBeUndefined()
  })

  it('keeps this tenant terminology across a same-identity unhealthy refresh', async () => {
    const checkHealth = vi.fn(async () => true)
    const runtime = makeRuntime({ checkHealth })
    const { locale, i18n } = setup({ runtime, healthGate: true })
    await locale.refreshOrganizationLocale(user, 'en')
    const calls = i18n.removeResourceBundle.mock.calls.length
    checkHealth.mockResolvedValue(false)
    await locale.refreshOrganizationLocale(user, 'en')
    expect(i18n.removeResourceBundle).toHaveBeenCalledTimes(calls)
  })
})
