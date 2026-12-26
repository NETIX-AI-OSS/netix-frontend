// @vitest-environment node
import {
  type AuthConfig,
  buildAuthConfig,
  COOKIE_REFRESH_TTL,
  COOKIE_TOKEN_TTL,
  LOGOUT_ENDPOINT,
  REFRESH_ENDPOINT,
  TOKEN_ENDPOINT,
  VERIFY_ENDPOINT,
} from './auth-config'

it('pins the fleet constants the seven app copies drifted around', () => {
  expect(COOKIE_TOKEN_TTL).toBe('43200')
  expect(COOKIE_REFRESH_TTL).toBe('172800')
  expect(TOKEN_ENDPOINT).toBe('/auth/token/')
  expect(REFRESH_ENDPOINT).toBe('/auth/token/refresh/')
  expect(VERIFY_ENDPOINT).toBe('/auth/token/verify/')
  expect(LOGOUT_ENDPOINT).toBe('/auth/logout/')
})

// envoy-ts-auth skips the server revocation call when LOGOUT_ENDPOINT is unset, so logout would
// only clear this browser's cookies and a copied token would stay valid until it expires.
it.each([
  ['deployed', { authBaseUrl: 'https://user.api.netixai.dev', hostname: 'viz.netixai.dev' }],
  ['dev', { authBaseUrl: '/user-api', dev: true, hostname: 'localhost' }],
])('revokes the server session on logout when %s', (_label, options) => {
  const config = buildAuthConfig({ baseDomain: 'netixai.dev', ...options })
  expect(config.LOGOUT_ENDPOINT).toBe('/auth/logout/')
  expect(`${config.AUTH_BASE_URL}${config.LOGOUT_ENDPOINT}`).toBe(
    `${options.authBaseUrl}/auth/logout/`,
  )
})

// `pnpm typecheck` is the assertion: requiring a new key would break hand-written configs in a minor release.
it('accepts a hand-written config from before LOGOUT_ENDPOINT existed', () => {
  const config: AuthConfig = {
    COOKIE_TOKEN_TTL,
    COOKIE_REFRESH_TTL,
    COOKIE_SECURE: true,
    COOKIE_DOMAIN: 'netixai.dev',
    LOGIN_PAGE_URL: 'https://netixai.dev/',
    AUTH_BASE_URL: 'https://user.api.netixai.dev',
    LAUNCHPAD_PAGE_URL: 'https://netixai.dev/',
    BASE_DOMAIN: 'netixai.dev',
    CURRENT_APP_DOMAIN: 'viz.netixai.dev',
    TOKEN_ENDPOINT,
    REFRESH_ENDPOINT,
    VERIFY_ENDPOINT,
  }
  expect(config.LOGOUT_ENDPOINT).toBeUndefined()
})

it('derives the whole deployed config from the base domain', () => {
  const config = buildAuthConfig({
    baseDomain: 'netixai.dev',
    authBaseUrl: 'https://user.api.netixai.dev',
    hostname: 'cafm.netixai.dev',
  })
  expect(config).toMatchObject({
    COOKIE_DOMAIN: 'netixai.dev',
    LOGIN_PAGE_URL: 'https://netixai.dev/',
    AUTH_BASE_URL: 'https://user.api.netixai.dev',
    LAUNCHPAD_PAGE_URL: 'https://netixai.dev/',
    BASE_DOMAIN: 'netixai.dev',
    CURRENT_APP_DOMAIN: 'cafm.netixai.dev',
    COOKIE_SECURE: true,
    LOGOUT_ENDPOINT: '/auth/logout/',
  })
  expect(config.ON_LOGIN).toBeUndefined()
  expect(config.ON_LOGOUT).toBeUndefined()
})

it.each(['localhost', '127.0.0.1', '10.0.0.1', 'dev-box.local'])(
  'scopes a plain host-only cookie to page host %s in dev, riding the proxy',
  (hostname) => {
    const config = buildAuthConfig({
      baseDomain: 'netixai.dev',
      authBaseUrl: '/user-api',
      dev: true,
      hostname,
    })
    expect(config).toMatchObject({
      // No Domain attribute (host-only) and no Secure: stored on localhost, 127.0.0.1 and a
      // plain-http VM address alike. envoy-ts-auth >= 2.0.2 writes SameSite=Lax for it.
      COOKIE_DOMAIN: '',
      COOKIE_SECURE: false,
      AUTH_BASE_URL: '/user-api',
      BASE_DOMAIN: hostname,
      CURRENT_APP_DOMAIN: hostname,
      // Derived but unused in dev: the hooks replace both navigations.
      LOGIN_PAGE_URL: 'https://netixai.dev/',
      LAUNCHPAD_PAGE_URL: 'https://netixai.dev/',
    })
  },
)

it('passes the dev sign-in prompt hooks through to envoy-ts-auth', () => {
  const onLogin = () => {}
  const onLogout = () => {}
  const config = buildAuthConfig({
    baseDomain: 'netixai.dev',
    authBaseUrl: '/user-api',
    dev: true,
    onLogin,
    onLogout,
  })
  expect(config.ON_LOGIN).toBe(onLogin)
  expect(config.ON_LOGOUT).toBe(onLogout)
  // No hostname given: the page host falls back to localhost.
  expect(config.BASE_DOMAIN).toBe('localhost')
  expect(config.CURRENT_APP_DOMAIN).toBe('localhost')
})

it.each([
  ['viz.netixai.dev', 'netixai.dev'],
  ['fire.nano.netixai.dev', 'nano.netixai.dev'],
  ['app.example.com', 'netixai.dev'],
])(
  'narrows BASE_DOMAIN for %s to %s while keeping fleet-wide cookies and redirects',
  (hostname, expectedBaseDomain) => {
    const config = buildAuthConfig({
      baseDomain: 'netixai.dev',
      authBaseUrl: 'https://user.api.netixai.dev',
      hostname,
      narrowBaseDomain: true,
    })
    expect(config).toMatchObject({
      BASE_DOMAIN: expectedBaseDomain,
      CURRENT_APP_DOMAIN: hostname,
      COOKIE_DOMAIN: 'netixai.dev',
      LOGIN_PAGE_URL: 'https://netixai.dev/',
      LAUNCHPAD_PAGE_URL: 'https://netixai.dev/',
    })
  },
)

it('narrows nothing in dev, where both domains are the page host', () => {
  const config = buildAuthConfig({
    baseDomain: 'netixai.dev',
    authBaseUrl: '/user-api',
    dev: true,
    hostname: 'fire.nano.netixai.dev',
    narrowBaseDomain: true,
  })
  expect(config.BASE_DOMAIN).toBe('fire.nano.netixai.dev')
  expect(config.CURRENT_APP_DOMAIN).toBe('fire.nano.netixai.dev')
})
