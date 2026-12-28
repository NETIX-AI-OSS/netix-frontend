import { Resource, i18n, InitOptions } from 'i18next';

declare let active: string;
declare let add: string;
declare let asset: string;
declare let back: string;
declare let cancel: string;
declare let close: string;
declare let confirm: string;
declare let created_on: string;
declare let dark: string;
declare let edit: string;
declare let email: string;
declare let home: string;
declare let light: string;
declare let loading: string;
declare let logout: string;
declare let na: string;
declare let name: string;
declare let next: string;
declare let no: string;
declare let no_data: string;
declare let open: string;
declare let profile: string;
declare let save: string;
declare let search: string;
declare let settings: string;
declare let status: string;
declare let submit: string;
declare let support: string;
declare let switch_organization: string;
declare let system: string;
declare let version: string;
declare let yes: string;


declare const export_default: {
  active: typeof active;
  add: typeof add;
  asset: typeof asset;
  back: typeof back;
  cancel: typeof cancel;
  close: typeof close;
  confirm: typeof confirm;
  created_on: typeof created_on;
  dark: typeof dark;
  edit: typeof edit;
  email: typeof email;
  home: typeof home;
  light: typeof light;
  loading: typeof loading;
  logout: typeof logout;
  na: typeof na;
  name: typeof name;
  next: typeof next;
  no: typeof no;
  no_data: typeof no_data;
  open: typeof open;
  profile: typeof profile;
  save: typeof save;
  search: typeof search;
  settings: typeof settings;
  status: typeof status;
  submit: typeof submit;
  support: typeof support;
  switch_organization: typeof switch_organization;
  system: typeof system;
  version: typeof version;
  yes: typeof yes;
};

declare const PLATFORM_LANGUAGES: readonly ["en", "ar", "fr", "es", "nl", "de", "ru"];
type PlatformLanguage = (typeof PLATFORM_LANGUAGES)[number];
declare const PLATFORM_LANGUAGE_INFO: {
    readonly en: {
        readonly nativeName: "English";
        readonly direction: "ltr";
    };
    readonly ar: {
        readonly nativeName: "العربية";
        readonly direction: "rtl";
    };
    readonly fr: {
        readonly nativeName: "Français";
        readonly direction: "ltr";
    };
    readonly es: {
        readonly nativeName: "Español";
        readonly direction: "ltr";
    };
    readonly nl: {
        readonly nativeName: "Nederlands";
        readonly direction: "ltr";
    };
    readonly de: {
        readonly nativeName: "Deutsch";
        readonly direction: "ltr";
    };
    readonly ru: {
        readonly nativeName: "Русский";
        readonly direction: "ltr";
    };
};

declare const COMMON_NAMESPACE = "common";
type CommonLanguage = PlatformLanguage;
type CommonKey = keyof typeof export_default;
declare const commonTranslations: {
    ar: {
        active: string;
        add: string;
        asset: string;
        back: string;
        cancel: string;
        close: string;
        confirm: string;
        created_on: string;
        dark: string;
        delete: string;
        edit: string;
        email: string;
        home: string;
        light: string;
        loading: string;
        logout: string;
        na: string;
        name: string;
        next: string;
        no: string;
        no_data: string;
        open: string;
        profile: string;
        save: string;
        search: string;
        settings: string;
        status: string;
        submit: string;
        support: string;
        switch_organization: string;
        system: string;
        version: string;
        yes: string;
    };
    en: {
        active: string;
        add: string;
        asset: string;
        back: string;
        cancel: string;
        close: string;
        confirm: string;
        created_on: string;
        dark: string;
        delete: string;
        edit: string;
        email: string;
        home: string;
        light: string;
        loading: string;
        logout: string;
        na: string;
        name: string;
        next: string;
        no: string;
        no_data: string;
        open: string;
        profile: string;
        save: string;
        search: string;
        settings: string;
        status: string;
        submit: string;
        support: string;
        switch_organization: string;
        system: string;
        version: string;
        yes: string;
    };
    es: {
        active: string;
        add: string;
        asset: string;
        back: string;
        cancel: string;
        close: string;
        confirm: string;
        created_on: string;
        dark: string;
        delete: string;
        edit: string;
        email: string;
        home: string;
        light: string;
        loading: string;
        logout: string;
        na: string;
        name: string;
        next: string;
        no: string;
        no_data: string;
        open: string;
        profile: string;
        save: string;
        search: string;
        settings: string;
        status: string;
        submit: string;
        support: string;
        switch_organization: string;
        system: string;
        version: string;
        yes: string;
    };
    fr: {
        active: string;
        add: string;
        asset: string;
        back: string;
        cancel: string;
        close: string;
        confirm: string;
        created_on: string;
        dark: string;
        delete: string;
        edit: string;
        email: string;
        home: string;
        light: string;
        loading: string;
        logout: string;
        na: string;
        name: string;
        next: string;
        no: string;
        no_data: string;
        open: string;
        profile: string;
        save: string;
        search: string;
        settings: string;
        status: string;
        submit: string;
        support: string;
        switch_organization: string;
        system: string;
        version: string;
        yes: string;
    };
    nl: {
        active: string;
        add: string;
        asset: string;
        back: string;
        cancel: string;
        close: string;
        confirm: string;
        created_on: string;
        dark: string;
        delete: string;
        edit: string;
        email: string;
        home: string;
        light: string;
        loading: string;
        logout: string;
        na: string;
        name: string;
        next: string;
        no: string;
        no_data: string;
        open: string;
        profile: string;
        save: string;
        search: string;
        settings: string;
        status: string;
        submit: string;
        support: string;
        switch_organization: string;
        system: string;
        version: string;
        yes: string;
    };
    de: {
        active: string;
        add: string;
        asset: string;
        back: string;
        cancel: string;
        close: string;
        confirm: string;
        created_on: string;
        dark: string;
        delete: string;
        edit: string;
        email: string;
        home: string;
        light: string;
        loading: string;
        logout: string;
        na: string;
        name: string;
        next: string;
        no: string;
        no_data: string;
        open: string;
        profile: string;
        save: string;
        search: string;
        settings: string;
        status: string;
        submit: string;
        support: string;
        switch_organization: string;
        system: string;
        version: string;
        yes: string;
    };
    ru: {
        active: string;
        add: string;
        asset: string;
        back: string;
        cancel: string;
        close: string;
        confirm: string;
        created_on: string;
        dark: string;
        delete: string;
        edit: string;
        email: string;
        home: string;
        light: string;
        loading: string;
        logout: string;
        na: string;
        name: string;
        next: string;
        no: string;
        no_data: string;
        open: string;
        profile: string;
        save: string;
        search: string;
        settings: string;
        status: string;
        submit: string;
        support: string;
        switch_organization: string;
        system: string;
        version: string;
        yes: string;
    };
};
/** Mergeable i18next resource bundle; apps deep-merge it under the `common` namespace. */
declare const commonResources: {
    ar: {
        common: {
            active: string;
            add: string;
            asset: string;
            back: string;
            cancel: string;
            close: string;
            confirm: string;
            created_on: string;
            dark: string;
            delete: string;
            edit: string;
            email: string;
            home: string;
            light: string;
            loading: string;
            logout: string;
            na: string;
            name: string;
            next: string;
            no: string;
            no_data: string;
            open: string;
            profile: string;
            save: string;
            search: string;
            settings: string;
            status: string;
            submit: string;
            support: string;
            switch_organization: string;
            system: string;
            version: string;
            yes: string;
        };
    };
    en: {
        common: {
            active: string;
            add: string;
            asset: string;
            back: string;
            cancel: string;
            close: string;
            confirm: string;
            created_on: string;
            dark: string;
            delete: string;
            edit: string;
            email: string;
            home: string;
            light: string;
            loading: string;
            logout: string;
            na: string;
            name: string;
            next: string;
            no: string;
            no_data: string;
            open: string;
            profile: string;
            save: string;
            search: string;
            settings: string;
            status: string;
            submit: string;
            support: string;
            switch_organization: string;
            system: string;
            version: string;
            yes: string;
        };
    };
    es: {
        common: {
            active: string;
            add: string;
            asset: string;
            back: string;
            cancel: string;
            close: string;
            confirm: string;
            created_on: string;
            dark: string;
            delete: string;
            edit: string;
            email: string;
            home: string;
            light: string;
            loading: string;
            logout: string;
            na: string;
            name: string;
            next: string;
            no: string;
            no_data: string;
            open: string;
            profile: string;
            save: string;
            search: string;
            settings: string;
            status: string;
            submit: string;
            support: string;
            switch_organization: string;
            system: string;
            version: string;
            yes: string;
        };
    };
    fr: {
        common: {
            active: string;
            add: string;
            asset: string;
            back: string;
            cancel: string;
            close: string;
            confirm: string;
            created_on: string;
            dark: string;
            delete: string;
            edit: string;
            email: string;
            home: string;
            light: string;
            loading: string;
            logout: string;
            na: string;
            name: string;
            next: string;
            no: string;
            no_data: string;
            open: string;
            profile: string;
            save: string;
            search: string;
            settings: string;
            status: string;
            submit: string;
            support: string;
            switch_organization: string;
            system: string;
            version: string;
            yes: string;
        };
    };
    nl: {
        common: {
            active: string;
            add: string;
            asset: string;
            back: string;
            cancel: string;
            close: string;
            confirm: string;
            created_on: string;
            dark: string;
            delete: string;
            edit: string;
            email: string;
            home: string;
            light: string;
            loading: string;
            logout: string;
            na: string;
            name: string;
            next: string;
            no: string;
            no_data: string;
            open: string;
            profile: string;
            save: string;
            search: string;
            settings: string;
            status: string;
            submit: string;
            support: string;
            switch_organization: string;
            system: string;
            version: string;
            yes: string;
        };
    };
    de: {
        common: {
            active: string;
            add: string;
            asset: string;
            back: string;
            cancel: string;
            close: string;
            confirm: string;
            created_on: string;
            dark: string;
            delete: string;
            edit: string;
            email: string;
            home: string;
            light: string;
            loading: string;
            logout: string;
            na: string;
            name: string;
            next: string;
            no: string;
            no_data: string;
            open: string;
            profile: string;
            save: string;
            search: string;
            settings: string;
            status: string;
            submit: string;
            support: string;
            switch_organization: string;
            system: string;
            version: string;
            yes: string;
        };
    };
    ru: {
        common: {
            active: string;
            add: string;
            asset: string;
            back: string;
            cancel: string;
            close: string;
            confirm: string;
            created_on: string;
            dark: string;
            delete: string;
            edit: string;
            email: string;
            home: string;
            light: string;
            loading: string;
            logout: string;
            na: string;
            name: string;
            next: string;
            no: string;
            no_data: string;
            open: string;
            profile: string;
            save: string;
            search: string;
            settings: string;
            status: string;
            submit: string;
            support: string;
            switch_organization: string;
            system: string;
            version: string;
            yes: string;
        };
    };
};

type Direction = 'ltr' | 'rtl';
type I18nPlugin = Parameters<i18n['use']>[0];
/** Synchronous key/value storage; `localStorage` satisfies it. */
type I18nSyncStorage = {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
};
type CreateI18nOptions = {
    resources: Resource;
    /** Defaults to the shared i18next singleton. */
    instance?: i18n;
    /** Passed to `instance.use()` in order; apps supply `initReactI18next`. */
    plugins?: I18nPlugin[];
    /** Defaults to the keys of `resources`. */
    supportedLngs?: readonly string[];
    fallbackLng?: string;
    /** Overrides the persisted/detected boot language. */
    lng?: string;
    debug?: boolean;
    /** 'native' leaves `lng` unset so the organization-locale runtime owns it. */
    platform?: 'web' | 'native';
    /** `null` disables persistence; omitted falls back to `localStorage` when reachable. */
    storage?: I18nSyncStorage | null;
    storageKey?: string;
    persistOnChange?: boolean;
    /** RN apps pass an `I18nManager` applier; the default writes `<html lang|dir>`. */
    applyDirection?: (language: string, dir: Direction) => void;
    /** Merged last, so it can override any default init option. */
    initOptions?: InitOptions;
};
/** Boots an i18next instance and keeps document direction and the stored language in sync. */
declare function createI18n(options: CreateI18nOptions): i18n;

/** Reduces a locale tag to a supported base tag, falling back when unrecognised. */
declare function normalizeLanguage<T extends string>(value: string | null | undefined, supported: readonly T[], fallback: T): T;

type LocaleTranslations = {
    [key: string]: string | LocaleTranslations;
};
type EffectiveLocale = {
    application: string;
    requested_language: string;
    resolved_language: string;
    available_languages: string[];
    revision: string;
    translations: LocaleTranslations;
};
type LocaleIdentity = {
    userId: string | number;
    organizationId: string | number;
};
type LocaleUser = {
    user_id?: string | number;
    id?: string | number;
    organization_id?: string | number;
    organization?: string | number;
    preferred_language?: string;
    organization_default_language?: string;
};
/** The subset of envoy-ts-auth's `LocaleRuntime` this module drives. */
interface LocaleRuntimeLike {
    setActiveIdentity(identity: LocaleIdentity | null): void;
    hydrate(identity: LocaleIdentity, language: string): Promise<{
        locale: EffectiveLocale;
    } | null>;
    refreshEffective(identity: LocaleIdentity, language: string): Promise<{
        locale: EffectiveLocale;
    }>;
    setPreferredLanguage(identity: LocaleIdentity, language: string): Promise<boolean>;
    reconcilePendingLanguage(identity: LocaleIdentity): Promise<boolean>;
    checkHealth?(): Promise<boolean>;
}
/** Asynchronous storage contract shared by `createBrowserLocaleStorage` and AsyncStorage. */
type LocaleAsyncStorage = {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
};
type OrganizationLocaleConfig = {
    i18n: i18n;
    storage: LocaleAsyncStorage;
    /** Called again whenever the trailing-slash-trimmed API origin changes. */
    createRuntime: (apiBaseUrl: string) => LocaleRuntimeLike;
    getApiBaseUrl: () => string | null | undefined;
    languageKey?: string;
    namespace?: string;
    pendingKeyPrefix?: string;
    defaultLanguage?: string;
    /** When true and the runtime exposes checkHealth, an unhealthy locale API skips the refresh. */
    healthGate?: boolean;
};
type OrganizationLocale = {
    getLocaleRuntime: () => LocaleRuntimeLike | null;
    clearActiveIdentity: () => void;
    applyLanguage: (language: string) => Promise<void>;
    hydrateBundledLanguage: () => Promise<string>;
    applyEffectiveLocale: (locale: EffectiveLocale) => Promise<void>;
    refreshOrganizationLocale: (user: LocaleUser, requestedLanguage?: string) => Promise<EffectiveLocale | null>;
    changeOrganizationLanguage: (language: string) => Promise<void>;
};
declare function localeIdentity(user: LocaleUser | null | undefined): LocaleIdentity | null;
/** Identity-scoped organization locale coordinator; one instance per app. */
declare function createOrganizationLocale(config: OrganizationLocaleConfig): OrganizationLocale;

type SessionLocaleStatus = 'signed-out' | 'checking' | 'ready' | 'unavailable';
type SessionLocaleState<User extends LocaleUser = LocaleUser> = {
    status: SessionLocaleStatus;
    /** The account verified for the stored credential, only while `ready`. */
    user: User | null;
    /** Revision of the organization catalog on screen; `null` while only bundled text shows. */
    revision: string | null;
};
/** Pass these on to `new LocaleRuntime(options)` from envoy-ts-auth. */
type SessionRuntimeOptions = {
    apiBaseUrl: string;
    application: string;
    storage: LocaleAsyncStorage;
    storageNamespace: string;
    getAccessToken: () => Promise<string | null>;
    fetch: typeof fetch;
};
type SessionLocaleConfig<User extends LocaleUser = LocaleUser> = Pick<OrganizationLocaleConfig, 'i18n' | 'storage' | 'getApiBaseUrl' | 'languageKey' | 'namespace' | 'pendingKeyPrefix' | 'defaultLanguage' | 'healthGate'> & {
    application: string;
    /** The credential as stored now. It is what a session is bound to, so it must not refresh. */
    getStoredToken: () => Promise<string | null>;
    /** May renew and store the credential. Used when none is stored, or the account refused it. */
    getToken?: () => Promise<string | null>;
    /**
     * The account behind exactly this bearer, for example `GET /auth/me/` sent with it. Return
     * `null` when the credential is refused; throw on a transient failure, which keeps a session
     * already verified for the same credential.
     */
    loadUser: (token: string) => Promise<User | null>;
    createRuntime: (options: SessionRuntimeOptions) => LocaleRuntimeLike;
    /** A further check of the account against the token, such as comparing its claims. */
    matchesToken?: (token: string, user: User) => boolean;
    /** Runs after a session's wording is removed, to restore anything the app layered itself. */
    onRetire?: () => void;
};
type SessionLocale<User extends LocaleUser = LocaleUser> = {
    /** Verifies the stored credential's account, then applies its language and catalog. */
    refresh: (language?: string) => Promise<EffectiveLocale | null>;
    /** Refreshes only when the stored credential changed. For focus and cookie events. */
    checkCredential: () => Promise<void>;
    /**
     * For the event that the account moved to another organization, which can keep its credential.
     * Takes the current wording down at once, then refreshes; an outage cannot keep it up.
     */
    organizationChanged: () => Promise<EffectiveLocale | null>;
    changeLanguage: (language: string) => Promise<void>;
    /** Ends the session: on logout and unmount. */
    clear: () => void;
    getState: () => SessionLocaleState<User>;
    subscribe: (listener: () => void) => () => void;
};
/**
 * `createOrganizationLocale` bound to one stored credential. Every account or organization change
 * retires the coordinator and its runtime, so a late answer cannot put one tenant's wording on
 * another tenant's screen. The app wires its own events to `refresh` and `checkCredential`.
 */
declare function createSessionLocale<User extends LocaleUser = LocaleUser>(config: SessionLocaleConfig<User>): SessionLocale<User>;

export { COMMON_NAMESPACE, PLATFORM_LANGUAGES, PLATFORM_LANGUAGE_INFO, commonResources, commonTranslations, createI18n, createOrganizationLocale, createSessionLocale, localeIdentity, normalizeLanguage };
export type { CommonKey, CommonLanguage, CreateI18nOptions, Direction, EffectiveLocale, I18nPlugin, I18nSyncStorage, LocaleAsyncStorage, LocaleIdentity, LocaleRuntimeLike, LocaleTranslations, LocaleUser, OrganizationLocale, OrganizationLocaleConfig, PlatformLanguage, SessionLocale, SessionLocaleConfig, SessionLocaleState, SessionLocaleStatus, SessionRuntimeOptions };
