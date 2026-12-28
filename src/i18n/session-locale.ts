import {
  createOrganizationLocale,
  type EffectiveLocale,
  type LocaleAsyncStorage,
  localeIdentity,
  type LocaleRuntimeLike,
  type LocaleUser,
  type OrganizationLocale,
  type OrganizationLocaleConfig,
} from './organization-locale'

export type SessionLocaleStatus = 'signed-out' | 'checking' | 'ready' | 'unavailable'

export type SessionLocaleState<User extends LocaleUser = LocaleUser> = {
  status: SessionLocaleStatus
  /** The account verified for the stored credential, only while `ready`. */
  user: User | null
  /** Revision of the organization catalog on screen; `null` while only bundled text shows. */
  revision: string | null
}

/** Pass these on to `new LocaleRuntime(options)` from envoy-ts-auth. */
export type SessionRuntimeOptions = {
  apiBaseUrl: string
  application: string
  storage: LocaleAsyncStorage
  storageNamespace: string
  getAccessToken: () => Promise<string | null>
  fetch: typeof fetch
}

export type SessionLocaleConfig<User extends LocaleUser = LocaleUser> = Pick<
  OrganizationLocaleConfig,
  | 'i18n'
  | 'storage'
  | 'getApiBaseUrl'
  | 'languageKey'
  | 'namespace'
  | 'pendingKeyPrefix'
  | 'defaultLanguage'
  | 'healthGate'
> & {
  application: string
  /** The credential as stored now. It is what a session is bound to, so it must not refresh. */
  getStoredToken: () => Promise<string | null>
  /** May renew and store the credential. Used when none is stored, or the account refused it. */
  getToken?: () => Promise<string | null>
  /**
   * The account behind exactly this bearer, for example `GET /auth/me/` sent with it. Return
   * `null` when the credential is refused; throw on a transient failure, which keeps a session
   * already verified for the same credential.
   */
  loadUser: (token: string) => Promise<User | null>
  createRuntime: (options: SessionRuntimeOptions) => LocaleRuntimeLike
  /** A further check of the account against the token, such as comparing its claims. */
  matchesToken?: (token: string, user: User) => boolean
  /** Runs after a session's wording is removed, to restore anything the app layered itself. */
  onRetire?: () => void
}

export type SessionLocale<User extends LocaleUser = LocaleUser> = {
  /** Verifies the stored credential's account, then applies its language and catalog. */
  refresh: (language?: string) => Promise<EffectiveLocale | null>
  /** Refreshes only when the stored credential changed. For focus and cookie events. */
  checkCredential: () => Promise<void>
  /**
   * For the event that the account moved to another organization, which can keep its credential.
   * Takes the current wording down at once, then refreshes; an outage cannot keep it up.
   */
  organizationChanged: () => Promise<EffectiveLocale | null>
  changeLanguage: (language: string) => Promise<void>
  /** Ends the session: on logout and unmount. */
  clear: () => void
  getState: () => SessionLocaleState<User>
  subscribe: (listener: () => void) => () => void
}

type Session<User> = {
  token: string
  user: User
  locale: OrganizationLocale
  /** Set once the coordinator knows the identity, so a language choice reaches the account. */
  activated: boolean
}

const RUNTIME_PENDING_PREFIX = 'envoy-ts-auth:locale:v1:pending:'

/**
 * `createOrganizationLocale` bound to one stored credential. Every account or organization change
 * retires the coordinator and its runtime, so a late answer cannot put one tenant's wording on
 * another tenant's screen. The app wires its own events to `refresh` and `checkCredential`.
 */
export function createSessionLocale<User extends LocaleUser = LocaleUser>(
  config: SessionLocaleConfig<User>,
): SessionLocale<User> {
  const { i18n, storage, application, languageKey = 'language' } = config
  const storageNamespace = `${application}:locale:v2`

  // A new catalog namespace leaves old, possibly mixed, caches behind. Queued language choices
  // stay at the address envoy-ts-auth has always used, so none is lost.
  const runtimeKey = (key: string) => {
    const scoped = `${storageNamespace}:pending:`
    return key.startsWith(scoped) ? RUNTIME_PENDING_PREFIX + key.slice(scoped.length) : key
  }
  const runtimeStorage: LocaleAsyncStorage = {
    getItem: (key) => storage.getItem(runtimeKey(key)),
    setItem: (key, value) => storage.setItem(runtimeKey(key), value),
    removeItem: (key) => storage.removeItem(runtimeKey(key)),
  }

  let session: Session<User> | null = null
  let observed: string | null | undefined
  let latestRefresh = 0
  let latestChoice = 0
  let lookups = 0
  /** The newest account lookup whose answer was used; an older one that arrives later is not. */
  let answeredLookup = 0
  let selecting: { session: Session<User>; done: Promise<void> } | null = null
  let state: SessionLocaleState<User> = { status: 'checking', user: null, revision: null }
  const listeners = new Set<() => void>()

  function publish(next: SessionLocaleState<User>): void {
    if (
      next.status === state.status &&
      next.user === state.user &&
      next.revision === state.revision
    ) {
      return
    }
    state = next
    listeners.forEach((listener) => listener())
  }

  function retire(status: SessionLocaleStatus): void {
    const previous = session
    session = null
    observed = undefined
    if (previous) {
      previous.locale.clearActiveIdentity()
      config.onRetire?.()
    }
    publish({ status, user: null, revision: null })
  }

  /** An unreadable credential counts as none. */
  async function storedToken(): Promise<string | null> {
    try {
      return await config.getStoredToken()
    } catch {
      return null
    }
  }

  const statusFor = (token: string | null): SessionLocaleStatus =>
    token ? 'checking' : 'signed-out'

  /** Whether `owner` is still the session of the stored credential; retires it when not. */
  async function owns(owner: Session<User>): Promise<boolean> {
    if (session !== owner) return false
    const token = await storedToken()
    if (session !== owner) return false
    if (token === owner.token) return true
    retire(statusFor(token))
    return false
  }

  function createRuntime(apiBaseUrl: string, owner: Session<User>): LocaleRuntimeLike {
    async function requireOwner(): Promise<void> {
      if (await owns(owner)) return
      const error = new Error('The locale session changed.')
      error.name = 'AbortError'
      throw error
    }
    const runtime = config.createRuntime({
      apiBaseUrl,
      application,
      storage: runtimeStorage,
      storageNamespace,
      getAccessToken: async () => {
        if (!(await owns(owner))) return null
        if (!config.getToken) return owner.token
        const token = await config.getToken()
        return token === owner.token && (await owns(owner)) ? token : null
      },
      fetch: async (input, init) => {
        await requireOwner()
        const response = await globalThis.fetch(input, init)
        await requireOwner()
        return response
      },
    })
    return {
      checkHealth: runtime.checkHealth?.bind(runtime),
      setActiveIdentity: (identity) => runtime.setActiveIdentity(identity),
      setPreferredLanguage: (identity, language) =>
        runtime.setPreferredLanguage(identity, language),
      reconcilePendingLanguage: (identity) => runtime.reconcilePendingLanguage(identity),
      hydrate: async (identity, language) => {
        const cached = await runtime.hydrate(identity, language)
        return (await owns(owner)) ? cached : null
      },
      refreshEffective: async (identity, language) => {
        const result = await runtime.refreshEffective(identity, language)
        await requireOwner()
        return result
      },
    }
  }

  function createSession(token: string, user: User): Session<User> {
    const next: Session<User> = {
      token,
      user,
      activated: false,
      locale: createOrganizationLocale({
        i18n,
        storage,
        languageKey,
        namespace: config.namespace,
        pendingKeyPrefix: config.pendingKeyPrefix,
        defaultLanguage: config.defaultLanguage,
        healthGate: config.healthGate,
        getApiBaseUrl: config.getApiBaseUrl,
        createRuntime: (apiBaseUrl) => createRuntime(apiBaseUrl, next),
      }),
    }
    return next
  }

  function matches(token: string, user: User): boolean {
    return localeIdentity(user) !== null && (config.matchesToken?.(token, user) ?? true)
  }

  function sameAccount(left: User, right: User): boolean {
    const a = localeIdentity(left)
    const b = localeIdentity(right)
    return (
      String(a?.userId) === String(b?.userId) &&
      String(a?.organizationId) === String(b?.organizationId)
    )
  }

  /** The session for the stored credential, its account verified now; `null` without one. */
  async function verify(current: () => boolean, retried = false): Promise<Session<User> | null> {
    let token = await storedToken()
    if (!current()) return null
    if (session && session.token !== token) retire(statusFor(token))

    /** The credential moved while we looked: look once more, then give up. */
    const again = () => {
      if (!retried) return verify(current, true)
      retire('unavailable')
      return null
    }

    try {
      if (!token && config.getToken) {
        await config.getToken()
        token = await storedToken()
        if (!current()) return null
      }
      if (!token) {
        retire('signed-out')
        observed = null
        return null
      }
      observed = token
      if (!session) publish({ status: 'checking', user: null, revision: null })

      const lookup = ++lookups
      const user = await config.loadUser(token)
      const stored = await storedToken()
      if (!current()) return null
      if (stored !== token) return again()
      if (lookup < answeredLookup) return session
      answeredLookup = lookup

      if (!user || !matches(token, user)) {
        if (!user && config.getToken) {
          const renewed = await config.getToken()
          const next = await storedToken()
          if (!current()) return null
          if (renewed && renewed !== token && renewed === next) return again()
        }
        retire('unavailable')
        observed = token
        return null
      }

      if (session?.token === token && sameAccount(session.user, user)) {
        session.user = user
        publish({ ...state, status: 'ready', user })
        return session
      }
      retire('checking')
      observed = token
      session = createSession(token, user)
      publish({ status: 'ready', user, revision: null })
      return session
    } catch {
      if (!current()) return null
      // The same credential was verified before, or meanwhile by another lookup; an outage does
      // not change whose it is.
      if (session && session.token === token) return session
      retire('unavailable')
      return null
    }
  }

  async function apply(
    owner: Session<User>,
    language: string | undefined,
    current: () => boolean,
  ): Promise<EffectiveLocale | null> {
    if (!(await owns(owner)) || session !== owner || !current()) return null
    try {
      owner.activated = true
      const locale = await owner.locale.refreshOrganizationLocale(owner.user, language)
      if (!locale || !(await owns(owner)) || session !== owner || !current()) return null
      publish({ ...state, revision: locale.revision })
      return locale
    } catch {
      // The bundled text of the chosen language is already on screen. The runtime also fails when
      // the SDK renewed the credential under it, which ends this session.
      await owns(owner)
      return null
    }
  }

  /** Settles once a language choice of the current session, if one is being saved, is done. */
  async function savedChoice(): Promise<void> {
    if (selecting && selecting.session === session) await selecting.done.catch(() => undefined)
  }

  async function refresh(language?: string): Promise<EffectiveLocale | null> {
    const request = ++latestRefresh
    const current = () => request === latestRefresh
    const token = await storedToken()
    if (!current()) return null
    if (session && session.token !== token) retire(statusFor(token))
    // Refreshing now would cancel a language choice that is still being saved.
    await savedChoice()
    if (!current()) return null
    const choice = latestChoice
    const owner = await verify(current)
    if (!owner || !current()) return null
    if (choice !== latestChoice) {
      // The user chose a language meanwhile. That choice applies the catalog itself, and the
      // account just read may still carry the language from before it.
      await savedChoice()
      if (owner.activated) return null
    }
    const locale = await apply(owner, language, current)
    if (locale || session || !current()) return locale
    // The credential was renewed or replaced on the way: once more with the stored one.
    const next = await verify(current)
    return next ? apply(next, language, current) : null
  }

  async function changeLanguage(language: string): Promise<void> {
    const choice = ++latestChoice
    const current = () => choice === latestChoice
    const token = await storedToken()
    if (!current()) return
    const owner = session && session.token === token ? session : await verify(current)
    if (!current()) return
    if (!owner) {
      await storage.setItem(languageKey, language)
      if (current()) await i18n.changeLanguage(language)
      return
    }
    const save = async () => {
      if (!owner.activated) await apply(owner, language, current)
      if (!(await owns(owner)) || session !== owner || !current()) return
      await owner.locale.changeOrganizationLanguage(language)
      // The account now prefers this language; a later refresh must not return to the old one.
      if ((await owns(owner)) && current()) {
        owner.user = { ...owner.user, preferred_language: language }
        publish({ ...state, user: owner.user })
      }
    }
    const pending = { session: owner, done: save() }
    selecting = pending
    try {
      await pending.done
    } finally {
      if (selecting === pending) selecting = null
    }
    // Retired while saving. The queued choice belongs to its account, so a renewed credential of
    // the same account picks it up and another account does not.
    if (!session && current()) await refresh()
  }

  return {
    refresh,
    changeLanguage,
    async checkCredential() {
      const token = await storedToken()
      if (token !== observed) await refresh()
    },
    organizationChanged() {
      latestChoice += 1
      selecting = null
      retire('checking')
      return refresh()
    },
    clear() {
      latestRefresh += 1
      latestChoice += 1
      selecting = null
      retire('signed-out')
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}
