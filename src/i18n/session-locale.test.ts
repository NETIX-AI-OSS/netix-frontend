// @vitest-environment node
import { createInstance } from 'i18next'

import type { EffectiveLocale, LocaleRuntimeLike } from './organization-locale'
import {
  createSessionLocale,
  type SessionLocaleConfig,
  type SessionRuntimeOptions,
} from './session-locale'

type User = { user_id: number; organization_id: number; preferred_language?: string }

const alice: User = { user_id: 1, organization_id: 10 }
const bob: User = { user_id: 2, organization_id: 20 }
const users: Record<string, User> = { 'token-a': alice, 'token-a2': alice, 'token-b': bob }
const wording: Record<number, string> = { 10: 'Alpha site', 20: 'Beta plant' }

const deferred = <T = void>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const effective = (organizationId: number, language: string): EffectiveLocale => ({
  application: 'app',
  requested_language: language,
  resolved_language: language,
  available_languages: ['en', 'ar'],
  revision: `rev-${organizationId}-${language}`,
  translations: { site: `${wording[organizationId]} ${language}` },
})

afterEach(() => vi.unstubAllGlobals())

type Overrides = Partial<SessionLocaleConfig<User>> & {
  token?: string | null
  runtime?: (options: SessionRuntimeOptions) => Partial<LocaleRuntimeLike>
}

/** A runtime that, like envoy-ts-auth, takes the bearer from the options and fetches through them. */
async function setup({ token = 'token-a', runtime, ...overrides }: Overrides = {}) {
  const i18n = createInstance()
  await i18n.init({
    lng: 'en',
    resources: { en: { translation: { site: 'Site' } }, ar: { translation: { site: 'موقع' } } },
  })
  const store = new Map<string, string>()
  const credential = { value: token as string | null }
  const options: SessionRuntimeOptions[] = []
  const saved: string[] = []
  const gate: { effective?: Promise<void> } = {}
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}')),
  )
  const createRuntime = vi.fn((given: SessionRuntimeOptions): LocaleRuntimeLike => {
    options.push(given)
    return {
      checkHealth: vi.fn(async () => true),
      setActiveIdentity: vi.fn(),
      hydrate: vi.fn(async () => null),
      refreshEffective: async (identity, language) => {
        const bearer = await given.getAccessToken()
        if (!bearer) throw new Error('no bearer')
        await given.fetch('https://um/effective')
        await gate.effective
        return { locale: effective(Number(identity.organizationId), language) }
      },
      setPreferredLanguage: vi.fn(async (identity, language) => {
        saved.push(`${identity.userId}:${language}`)
        return true
      }),
      reconcilePendingLanguage: vi.fn(async () => false),
      ...runtime?.(given),
    }
  })
  const onRetire = vi.fn()
  const loadUser = vi.fn(async (bearer: string): Promise<User | null> => users[bearer] ?? null)
  const locale = createSessionLocale<User>({
    application: 'app',
    i18n,
    storage: {
      getItem: async (key) => store.get(key) ?? null,
      setItem: async (key, value) => void store.set(key, value),
      removeItem: async (key) => void store.delete(key),
    },
    getApiBaseUrl: () => 'https://um',
    getStoredToken: async () => credential.value,
    loadUser,
    createRuntime,
    onRetire,
    ...overrides,
  })
  const site = () => i18n.t('site')
  return { locale, i18n, store, credential, options, saved, gate, loadUser, onRetire, site }
}

describe('createSessionLocale', () => {
  it('applies the verified account wording and publishes the state', async () => {
    const { locale, site } = await setup()
    const seen = vi.fn()
    const unsubscribe = locale.subscribe(seen)
    // Not 'signed-out': an app may send a signed-out visitor to the login page.
    expect(locale.getState()).toEqual({ status: 'checking', user: null, revision: null })

    await expect(locale.refresh()).resolves.toMatchObject({ revision: 'rev-10-en' })

    expect(site()).toBe('Alpha site en')
    expect(locale.getState()).toEqual({ status: 'ready', user: alice, revision: 'rev-10-en' })
    expect(seen).toHaveBeenCalled()
    unsubscribe()
    seen.mockClear()
    locale.clear()
    expect(seen).not.toHaveBeenCalled()
  })

  it('removes the wording on clear', async () => {
    const { locale, site, onRetire } = await setup()
    await locale.refresh()
    locale.clear()
    expect(site()).toBe('Site')
    expect(onRetire).toHaveBeenCalledTimes(1)
    expect(locale.getState().status).toBe('signed-out')
  })

  it('never shows a late catalog of the previous account', async () => {
    const { locale, site, credential, gate } = await setup()
    const slow = deferred()
    gate.effective = slow.promise
    const first = locale.refresh()
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled())

    credential.value = 'token-b'
    gate.effective = undefined
    await locale.refresh()
    expect(site()).toBe('Beta plant en')
    slow.resolve()
    await expect(first).resolves.toBeNull()

    expect(site()).toBe('Beta plant en')
    expect(locale.getState()).toMatchObject({ user: bob, revision: 'rev-20-en' })
  })

  it('drops a response when the credential changed with no event, and follows the new one', async () => {
    const { locale, site, credential, gate, i18n } = await setup()
    const slow = deferred()
    gate.effective = slow.promise
    const first = locale.refresh()
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled())

    const change = vi.spyOn(i18n, 'addResourceBundle')
    credential.value = 'token-b'
    slow.resolve()
    await expect(first).resolves.toMatchObject({ revision: 'rev-20-en' })

    expect(site()).toBe('Beta plant en')
    expect(JSON.stringify(change.mock.calls)).not.toContain('Alpha')
    expect(locale.getState()).toMatchObject({ status: 'ready', user: bob, revision: 'rev-20-en' })
  })

  it('takes the old wording down before the next account is verified', async () => {
    const { locale, site, credential, loadUser } = await setup()
    await locale.refresh()
    credential.value = 'token-b'
    const slow = deferred<User>()
    loadUser.mockReturnValueOnce(slow.promise)
    const next = locale.checkCredential()

    await vi.waitFor(() => expect(site()).toBe('Site'))
    expect(locale.getState().status).toBe('checking')
    slow.resolve(bob)
    await next
    expect(site()).toBe('Beta plant en')
  })

  it('refreshes on checkCredential only when the credential changed', async () => {
    const { locale, loadUser, credential } = await setup()
    await locale.checkCredential()
    await locale.checkCredential()
    expect(loadUser).toHaveBeenCalledTimes(1)
    credential.value = null
    await locale.checkCredential()
    await locale.checkCredential()
    expect(locale.getState().status).toBe('signed-out')
    expect(loadUser).toHaveBeenCalledTimes(1)
  })

  it('keeps the runtime caches under a scoped namespace and the old pending outbox', async () => {
    const { locale, store, options } = await setup()
    await locale.refresh()
    const [given] = options
    expect(given).toMatchObject({
      application: 'app',
      apiBaseUrl: 'https://um',
      storageNamespace: 'app:locale:v2',
    })
    await given!.storage.setItem('app:locale:v2:pending:1:10', 'queued')
    await given!.storage.setItem('app:locale:v2:cache', 'catalog')
    expect(store.get('envoy-ts-auth:locale:v1:pending:1:10')).toBe('queued')
    expect(store.get('app:locale:v2:cache')).toBe('catalog')
    await expect(given!.storage.getItem('app:locale:v2:pending:1:10')).resolves.toBe('queued')
    await given!.storage.removeItem('app:locale:v2:pending:1:10')
    expect(store.has('envoy-ts-auth:locale:v1:pending:1:10')).toBe(false)
  })

  it('gives a retired runtime no bearer and no network', async () => {
    const { locale, options, credential } = await setup()
    await locale.refresh()
    const [first] = options
    await expect(first!.getAccessToken()).resolves.toBe('token-a')
    credential.value = 'token-b'
    await locale.refresh()
    await expect(first!.getAccessToken()).resolves.toBeNull()
    await expect(first!.fetch('https://um/x')).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('hands out the bearer only while the SDK agrees with the stored one', async () => {
    let sdk = 'token-a'
    const { locale, options } = await setup({ getToken: async () => sdk })
    await locale.refresh()
    await expect(options[0]!.getAccessToken()).resolves.toBe('token-a')
    sdk = 'token-renewed'
    await expect(options[0]!.getAccessToken()).resolves.toBeNull()
  })

  it('discards a cached catalog read for a retired session', async () => {
    const cached = deferred<{ locale: EffectiveLocale }>()
    const hydrate = vi.fn(() => cached.promise)
    const { locale, site, credential } = await setup({ runtime: () => ({ hydrate }) })
    const first = locale.refresh()
    await vi.waitFor(() => expect(hydrate).toHaveBeenCalled())
    credential.value = null
    cached.resolve({ locale: effective(10, 'en') })
    await first
    expect(site()).toBe('Site')
    expect(locale.getState().status).toBe('signed-out')
  })

  it('works with a runtime that has no health check', async () => {
    const { locale, site } = await setup({
      healthGate: true,
      runtime: () => ({ checkHealth: undefined }),
    })
    await locale.refresh()
    expect(site()).toBe('Alpha site en')
  })

  it('leaves bundled text when the locale API fails', async () => {
    const { locale, site } = await setup({
      runtime: () => ({
        refreshEffective: async () => {
          throw new Error('down')
        },
      }),
    })
    await expect(locale.refresh('ar')).resolves.toBeNull()
    expect(site()).toBe('موقع')
    expect(locale.getState()).toMatchObject({ status: 'ready', revision: null })
  })

  it('is signed out without a credential, after letting the SDK renew it', async () => {
    const getToken = vi.fn(async () => null)
    const { locale, loadUser } = await setup({ token: null, getToken })
    await expect(locale.refresh()).resolves.toBeNull()
    expect(getToken).toHaveBeenCalled()
    expect(loadUser).not.toHaveBeenCalled()
    expect(locale.getState().status).toBe('signed-out')
  })

  it('uses a credential the SDK renews on the way in', async () => {
    const context = await setup({
      token: null,
      getToken: async () => (context.credential.value = 'token-a'),
    })
    await context.locale.refresh()
    expect(context.site()).toBe('Alpha site en')
  })

  it('treats an unreadable credential as none', async () => {
    const { locale } = await setup({
      getStoredToken: async () => {
        throw new Error('blocked')
      },
    })
    await locale.refresh()
    expect(locale.getState().status).toBe('signed-out')
  })

  it.each<[string, Overrides]>([
    ['the server refuses the account', { loadUser: async () => null }],
    ['the account has no organization', { loadUser: async () => ({ user_id: 1 }) as User }],
    ['the token check fails', { matchesToken: () => false }],
    [
      'the lookup fails on a new session',
      {
        loadUser: async () => {
          throw new Error('offline')
        },
      },
    ],
  ])('is unavailable when %s', async (_name, overrides) => {
    const { locale, site, loadUser } = await setup(overrides)
    await expect(locale.refresh()).resolves.toBeNull()
    expect(site()).toBe('Site')
    expect(locale.getState()).toEqual({ status: 'unavailable', user: null, revision: null })
    loadUser.mockClear()
    await locale.checkCredential()
    expect(loadUser).not.toHaveBeenCalled()
  })

  it('keeps a verified session through an outage of the account lookup', async () => {
    const { locale, site, loadUser } = await setup()
    await locale.refresh()
    loadUser.mockRejectedValueOnce(new Error('offline'))
    await locale.refresh()
    expect(site()).toBe('Alpha site en')
    expect(locale.getState().status).toBe('ready')
  })

  it('ends a verified session when the server refuses it', async () => {
    const { locale, site, loadUser } = await setup()
    await locale.refresh()
    loadUser.mockResolvedValueOnce(null)
    await locale.refresh()
    expect(site()).toBe('Site')
    expect(locale.getState().status).toBe('unavailable')
  })

  it('retries once with a renewed credential when the account refuses the old one', async () => {
    const context = await setup({
      token: 'expired',
      getToken: async () => (context.credential.value = 'token-a'),
    })
    await context.locale.refresh()
    expect(context.site()).toBe('Alpha site en')
  })

  it('gives up when the renewed credential is refused too', async () => {
    let renewals = 0
    const context = await setup({
      token: 'expired',
      getToken: async () => (context.credential.value = `expired-${++renewals}`),
    })
    await context.locale.refresh()
    expect(renewals).toBe(2)
    expect(context.locale.getState().status).toBe('unavailable')
  })

  it('looks again when the credential moves during the lookup', async () => {
    const context = await setup()
    context.loadUser.mockImplementationOnce(async () => {
      context.credential.value = 'token-b'
      return alice
    })
    await context.locale.refresh()
    expect(context.site()).toBe('Beta plant en')
  })

  it('gives up when the credential never settles', async () => {
    const context = await setup()
    let turn = 0
    context.loadUser.mockImplementation(async () => {
      context.credential.value = `moving-${++turn}`
      return alice
    })
    await context.locale.refresh()
    expect(context.locale.getState().status).toBe('unavailable')
    expect(context.loadUser).toHaveBeenCalledTimes(2)
  })

  it('lets only the latest of two refreshes act', async () => {
    const { locale, loadUser } = await setup()
    const slow = deferred<User>()
    loadUser.mockReturnValueOnce(slow.promise)
    const first = locale.refresh()
    await vi.waitFor(() => expect(loadUser).toHaveBeenCalled())
    const second = locale.refresh()
    await second
    slow.resolve(bob)
    await expect(first).resolves.toBeNull()
    expect(locale.getState().user).toBe(alice)
  })

  it('does nothing after clear, whatever was in flight', async () => {
    const { locale, site, loadUser } = await setup()
    const slow = deferred<User>()
    loadUser.mockReturnValueOnce(slow.promise)
    const first = locale.refresh()
    const second = locale.refresh()
    await vi.waitFor(() => expect(loadUser).toHaveBeenCalled())
    locale.clear()
    slow.resolve(alice)
    await Promise.all([first, second])
    expect(site()).toBe('Site')
    expect(locale.getState().status).toBe('signed-out')
  })

  it('saves a language choice to the account', async () => {
    const { locale, site, saved, i18n } = await setup()
    await locale.refresh()
    await locale.changeLanguage('ar')
    expect(saved).toEqual(['1:ar'])
    expect(i18n.language).toBe('ar')
    expect(site()).toBe('Alpha site ar')
  })

  it('verifies the account first when a choice comes before any refresh', async () => {
    const { locale, saved, site } = await setup()
    await locale.changeLanguage('ar')
    expect(saved).toEqual(['1:ar'])
    expect(site()).toBe('Alpha site ar')
  })

  it('saves the choice of a new account to that account only', async () => {
    const { locale, saved, credential, site } = await setup()
    await locale.refresh()
    credential.value = 'token-b'
    await locale.changeLanguage('ar')
    expect(saved).toEqual(['2:ar'])
    expect(site()).toBe('Beta plant ar')
  })

  it('keeps a choice on this device while signed out', async () => {
    const { locale, store, i18n, saved } = await setup({ token: null })
    await locale.changeLanguage('ar')
    expect(store.get('language')).toBe('ar')
    expect(i18n.language).toBe('ar')
    expect(saved).toEqual([])
  })

  it('lets a refresh wait for a choice that is being saved', async () => {
    const done = deferred<boolean>()
    const setPreferredLanguage = vi.fn(() => done.promise)
    const { locale, i18n } = await setup({ runtime: () => ({ setPreferredLanguage }) })
    await locale.refresh()
    const choice = locale.changeLanguage('ar')
    await vi.waitFor(() => expect(setPreferredLanguage).toHaveBeenCalled())
    let refreshed = false
    const refresh = locale.refresh().then(() => void (refreshed = true))
    await Promise.resolve()
    expect(refreshed).toBe(false)
    done.resolve(true)
    await Promise.all([choice, refresh])
    expect(i18n.language).toBe('ar')
  })

  it('refreshes anyway after a choice that failed', async () => {
    const done = deferred()
    const setPreferredLanguage = vi.fn(async () => {
      await done.promise
      throw new Error('rejected')
    })
    const { locale } = await setup({ runtime: () => ({ setPreferredLanguage }) })
    await locale.refresh()
    const choice = expect(locale.changeLanguage('ar')).rejects.toThrow('rejected')
    await vi.waitFor(() => expect(setPreferredLanguage).toHaveBeenCalled())
    const refresh = locale.refresh()
    done.resolve()
    await choice
    await refresh
    expect(locale.getState().status).toBe('ready')
  })

  it('applies only the latest of two choices', async () => {
    const { locale, saved, i18n } = await setup()
    await locale.refresh()
    await Promise.all([locale.changeLanguage('en'), locale.changeLanguage('ar')])
    expect(saved).toEqual(['1:ar'])
    expect(i18n.language).toBe('ar')
  })

  it('does not trust a credential read that finishes after clear', async () => {
    const slow = deferred<string>()
    let hold = false
    const context = await setup({
      getStoredToken: async () => (hold ? slow.promise : context.credential.value),
    })
    await context.locale.refresh()
    hold = true
    const bearer = context.options[0]!.getAccessToken()
    context.locale.clear()
    slow.resolve('token-a')
    await expect(bearer).resolves.toBeNull()
  })

  it.each([1, 2])('stops when cleared during credential read %i', async (read) => {
    let reads = 0
    const context = await setup({
      getStoredToken: async () => {
        if (++reads === read) context.locale.clear()
        return 'token-a'
      },
    })
    await expect(context.locale.refresh()).resolves.toBeNull()
    expect(context.loadUser).not.toHaveBeenCalled()
  })

  it('stops when cleared while the SDK renews a missing credential', async () => {
    const context = await setup({
      token: null,
      getToken: async () => {
        context.locale.clear()
        return (context.credential.value = 'token-a')
      },
    })
    await context.locale.refresh()
    expect(context.loadUser).not.toHaveBeenCalled()
  })

  it('stops when cleared while the SDK renews a refused credential', async () => {
    const context = await setup({
      token: 'expired',
      getToken: async () => {
        context.locale.clear()
        return (context.credential.value = 'token-a')
      },
    })
    await context.locale.refresh()
    expect(context.loadUser).toHaveBeenCalledTimes(1)
    expect(context.locale.getState().status).toBe('signed-out')
  })

  it('is unavailable when the SDK only repeats the refused credential', async () => {
    const { locale, loadUser } = await setup({
      token: 'expired',
      getToken: async () => 'expired',
    })
    await locale.refresh()
    expect(loadUser).toHaveBeenCalledTimes(1)
    expect(locale.getState().status).toBe('unavailable')
  })

  it('ignores a lookup that fails after clear', async () => {
    const context = await setup()
    context.loadUser.mockImplementationOnce(async () => {
      context.locale.clear()
      throw new Error('offline')
    })
    await context.locale.refresh()
    expect(context.locale.getState().status).toBe('signed-out')
  })

  it('applies nothing when a listener ends the session', async () => {
    const context = await setup()
    context.locale.subscribe(() => {
      if (context.locale.getState().status === 'ready') context.locale.clear()
    })
    await expect(context.locale.refresh()).resolves.toBeNull()
    expect(context.site()).toBe('Site')
  })

  it('saves nothing when the session ends while a first choice is applied', async () => {
    const context = await setup()
    context.locale.subscribe(() => {
      if (context.locale.getState().revision) context.locale.clear()
    })
    await context.locale.changeLanguage('ar')
    expect(context.saved).toEqual([])
    expect(context.site()).toBe('موقع')
  })

  it('drops a waiting refresh that clear overtakes', async () => {
    const done = deferred<boolean>()
    const setPreferredLanguage = vi.fn(() => done.promise)
    const { locale, loadUser } = await setup({ runtime: () => ({ setPreferredLanguage }) })
    await locale.refresh()
    const choice = locale.changeLanguage('ar')
    await vi.waitFor(() => expect(setPreferredLanguage).toHaveBeenCalled())
    loadUser.mockClear()
    const refresh = locale.refresh()
    await new Promise((resolve) => setTimeout(resolve))
    locale.clear()
    done.resolve(true)
    await Promise.all([choice, expect(refresh).resolves.toBeNull()])
    expect(loadUser).not.toHaveBeenCalled()
  })

  it('lets a later choice replace one still waiting for verification', async () => {
    const context = await setup()
    const slow = deferred<User>()
    context.loadUser.mockReturnValueOnce(slow.promise)
    const first = context.locale.changeLanguage('en')
    await vi.waitFor(() => expect(context.loadUser).toHaveBeenCalled())
    await context.locale.changeLanguage('ar')
    slow.resolve(alice)
    await first
    expect(context.saved).toEqual(['1:ar'])
    expect(context.i18n.language).toBe('ar')
  })

  it('renders only the latest choice made while signed out', async () => {
    const slow = deferred()
    const setItem = vi.fn<(key: string, value: string) => Promise<void>>(async () => undefined)
    setItem.mockReturnValueOnce(slow.promise)
    const { locale, i18n } = await setup({
      token: null,
      storage: { getItem: async () => null, setItem, removeItem: async () => undefined },
    })
    const change = vi.spyOn(i18n, 'changeLanguage')
    const first = locale.changeLanguage('en')
    await vi.waitFor(() => expect(setItem).toHaveBeenCalled())
    await locale.changeLanguage('ar')
    slow.resolve()
    await first
    expect(change.mock.calls).toEqual([['ar']])
  })

  it('applies nothing when the credential changes right after verification', async () => {
    let reads = 0
    const { locale } = await setup({
      getStoredToken: async () => (++reads < 4 ? 'token-a' : null),
    })
    await expect(locale.refresh()).resolves.toBeNull()
    expect(fetch).not.toHaveBeenCalled()
    expect(locale.getState().status).toBe('signed-out')
  })

  it('reports no catalog when the credential changes as the refresh finishes', async () => {
    const context = await setup({
      runtime: () => ({
        reconcilePendingLanguage: async () => {
          context.credential.value = null
          return false
        },
      }),
    })
    await expect(context.locale.refresh()).resolves.toBeNull()
    expect(context.site()).toBe('Site')
    expect(context.locale.getState().status).toBe('signed-out')
  })

  it('keeps waiting on the newest of two choices being saved', async () => {
    const gates = [deferred<boolean>(), deferred<boolean>()]
    let calls = 0
    const setPreferredLanguage = vi.fn(() => gates[calls++]!.promise)
    const { locale } = await setup({ runtime: () => ({ setPreferredLanguage }) })
    await locale.refresh()
    const first = locale.changeLanguage('ar')
    await vi.waitFor(() => expect(setPreferredLanguage).toHaveBeenCalledTimes(1))
    const second = locale.changeLanguage('en')
    await vi.waitFor(() => expect(setPreferredLanguage).toHaveBeenCalledTimes(2))
    gates[0]!.resolve(true)
    await first
    let refreshed = false
    const refresh = locale.refresh().then(() => void (refreshed = true))
    await new Promise((resolve) => setTimeout(resolve))
    expect(refreshed).toBe(false)
    gates[1]!.resolve(true)
    await Promise.all([second, refresh])
  })

  it('recovers when the SDK renews the credential while the catalog is fetched', async () => {
    const context = await setup({ getToken: async () => (context.credential.value = 'token-a2') })
    await expect(context.locale.refresh()).resolves.toMatchObject({ revision: 'rev-10-en' })
    expect(context.site()).toBe('Alpha site en')
    expect(context.locale.getState().status).toBe('ready')
  })

  it('gives up after one more look when the credential is gone', async () => {
    const context = await setup({
      runtime: () => ({
        hydrate: async () => {
          context.credential.value = null
          return null
        },
      }),
    })
    await expect(context.locale.refresh()).resolves.toBeNull()
    expect(context.locale.getState().status).toBe('signed-out')
  })

  it('keeps a queued choice when the credential is renewed while it is saved', async () => {
    const context = await setup({
      runtime: () => ({
        setPreferredLanguage: async () => {
          context.credential.value = 'token-a2'
          return false
        },
      }),
    })
    await context.locale.refresh()
    await context.locale.changeLanguage('ar')
    expect(context.site()).toBe('Alpha site ar')
    expect(context.locale.getState().status).toBe('ready')
  })

  it('does not carry a choice over to another account', async () => {
    const context = await setup({
      runtime: () => ({
        setPreferredLanguage: async () => {
          context.credential.value = 'token-b'
          return false
        },
      }),
    })
    context.loadUser.mockImplementation(async (bearer) =>
      bearer === 'token-b' ? { ...bob, preferred_language: 'en' } : alice,
    )
    await context.locale.refresh()
    await context.locale.changeLanguage('ar')
    expect(context.site()).toBe('Beta plant en')
    expect(context.saved).toEqual([])
  })

  it('does not return to the old language when a choice overtakes a refresh', async () => {
    const { locale, loadUser, i18n, saved } = await setup()
    const english = { ...alice, preferred_language: 'en' }
    loadUser.mockResolvedValue(english)
    await locale.refresh()
    const slow = deferred<User>()
    loadUser.mockReturnValueOnce(slow.promise)
    const refresh = locale.refresh()
    await vi.waitFor(() => expect(loadUser).toHaveBeenCalledTimes(2))
    await locale.changeLanguage('ar')
    slow.resolve(english)
    await expect(refresh).resolves.toBeNull()
    expect(saved).toEqual(['1:ar'])
    expect(i18n.language).toBe('ar')
  })

  it('waits for a choice that started during the account lookup', async () => {
    const done = deferred<boolean>()
    const setPreferredLanguage = vi.fn(() => done.promise)
    const { locale, loadUser, i18n } = await setup({ runtime: () => ({ setPreferredLanguage }) })
    await locale.refresh()
    const slow = deferred<User>()
    loadUser.mockReturnValueOnce(slow.promise)
    const refresh = locale.refresh()
    await vi.waitFor(() => expect(loadUser).toHaveBeenCalledTimes(2))
    const choice = locale.changeLanguage('ar')
    await vi.waitFor(() => expect(setPreferredLanguage).toHaveBeenCalled())
    slow.resolve({ ...alice, preferred_language: 'en' })
    done.resolve(true)
    await Promise.all([refresh, choice])
    expect(i18n.language).toBe('ar')
  })

  it('keeps the chosen language through a later outage of the account lookup', async () => {
    const { locale, loadUser, i18n } = await setup()
    loadUser.mockResolvedValueOnce({ ...alice, preferred_language: 'en' })
    await locale.refresh()
    await locale.changeLanguage('ar')
    loadUser.mockRejectedValueOnce(new Error('offline'))
    await locale.refresh()
    expect(i18n.language).toBe('ar')
  })

  it('applies the catalog itself when the choice made meanwhile could not', async () => {
    const { locale, loadUser, site } = await setup()
    const slow = deferred<User>()
    loadUser.mockReturnValueOnce(slow.promise)
    const refresh = locale.refresh()
    await vi.waitFor(() => expect(loadUser).toHaveBeenCalledTimes(1))
    loadUser.mockRejectedValueOnce(new Error('offline'))
    await locale.changeLanguage('ar')
    slow.resolve(alice)
    await refresh
    expect(site()).toBe('Alpha site ar')
  })

  it('ignores an account answer older than the one in use', async () => {
    const { locale, loadUser, site } = await setup()
    const older = deferred<User>()
    loadUser.mockReturnValueOnce(older.promise)
    const refresh = locale.refresh()
    await vi.waitFor(() => expect(loadUser).toHaveBeenCalledTimes(1))
    // The same credential now belongs to another organization.
    loadUser.mockResolvedValueOnce({ user_id: 1, organization_id: 20 })
    await locale.changeLanguage('en')
    expect(site()).toBe('Beta plant en')
    older.resolve(alice)
    await refresh
    expect(site()).toBe('Beta plant en')
    expect(locale.getState().user).toMatchObject({ organization_id: 20 })
  })

  it('takes the wording down when the organization changes under the same credential', async () => {
    const { locale, loadUser, site } = await setup()
    await locale.refresh()
    loadUser.mockRejectedValueOnce(new Error('offline'))
    const offline = locale.organizationChanged()
    expect(site()).toBe('Site')
    await expect(offline).resolves.toBeNull()
    expect(site()).toBe('Site')
    expect(locale.getState().status).toBe('unavailable')

    loadUser.mockResolvedValueOnce({ user_id: 1, organization_id: 20 })
    await locale.organizationChanged()
    expect(site()).toBe('Beta plant en')
  })
})
