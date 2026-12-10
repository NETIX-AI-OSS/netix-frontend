# Review guide: netix-frontend

## What this is

The shared NETIX frontend platform, public under AGPL-3.0: an importable runtime contract
(`./api`, `./api/auth-config`, `./auth`, `./hooks`, `./i18n`, `./utils`, `./utils/dom`,
`./theme`, `./tokens`, CSS and `presets/*`), a shadcn registry of copy-in components (`@netix`),
and the `netix` scaffolding CLI. It is never published to npm: apps install an immutable git tag
(`github:NETIX-AI-OSS/netix-frontend#vX.Y.Z`) and get the committed `dist/` as-is. Every NETIX
React app, the React Native apps and the nano demos depend on it, so a bug here ships to the
whole fleet on the next pin bump.

## Map

- `src/api/` HTTP client (`createHttpClient`, `createMutator`), `ApiError`, error and retry interceptors, Sentry filters, `buildAuthConfig` (`src/api/auth-config.ts`), dev sign-in; `src/api/index.native.ts` the react-native entry
- `src/auth/` `normalizeCurrentUser`, `derivePermissions`, `hasPermission`; `src/hooks/` `useCurrentUser`, `usePermissions`, `usePermissionsFrom`, URL state hooks
- `src/i18n/` `createI18n`, `createOrganizationLocale`, `PLATFORM_LANGUAGES`, `src/i18n/locales/common.*.json`
- `src/tokens/`, `src/theme/` tokens and `ThemeProvider`; source of truth `tokens/netix.tokens.json`, generator `scripts/gen-tokens.mjs`
- `src/utils/` pure helpers; `src/utils/dom/` browser-only helpers
- `src/cli/` the `netix` bin: `commands/`, `transforms.ts`, `service-files.ts`, `refs.ts` (`LIB_REF`, `REGISTRY_REF`, `SHADCN_VERSION`), `services.ts` reading `services.json`
- `registry/netix/ui/` primitives, `registry/netix/components/` composites, `registry.json` the item list
- `tsup.config.ts` entries and externals; `vitest.config.ts` coverage gates; `tests/fixtures/mini-template/` verbatim frontend-template files for CLI tests
- Generated and committed, never hand-edited: `dist/`, `r/`, `src/tokens/tokens.ts`, `src/tokens/theme-init-snippet.ts`, `src/tokens/style-names.ts`

## Invariants

- INV-1 Public API is backward compatible. No name exported from `src/*/index.ts` or `src/api/index.native.ts` and no key under `exports` in `package.json` is removed, renamed or narrowed in a minor or patch release; a removal needs a major version and a CHANGELOG migration note. Why: v2.0.0 dropped the SWR retry helpers and `createDevTokenManager`, apps broke and both were restored (#10, #13). Check: `git diff <base> -- package.json 'src/*/index.ts' src/api/index.native.ts` shows no removed export line.
- INV-2 A change under `src/`, `tokens/`, `scripts/`, `registry/` or `registry.json` commits the regenerated `dist/`, `r/` and the three generated `src/tokens` files in the same PR, and a diff that edits those outputs without a matching source change is wrong. Why: consumers get `dist/` straight from the tag, and CI runs `git diff --exit-code -- dist r src/tokens/...` after `pnpm build` and `pnpm registry:build`. Check: the changed-file list pairs every source change with its `dist/` (or `r/`) counterpart.
- INV-3 The package keeps zero runtime `dependencies`. A third-party import in the library entries is a peer: listed in `peerDependencies` (and `peerDependenciesMeta` optional unless every consumer has it) and in `external` in `tsup.config.ts`. Only the tiny class utilities in `noExternal` are bundled. CLI-only libraries stay devDependencies and go in the CLI entry's `noExternal`. Why: a bundled React, axios or i18next gives apps two copies and broken context or interceptors; an unbundled CLI dep makes the installed bin crash (#4). Check: `rg -n "^import .* from '[^./]" <changed src file>` against `tsup.config.ts`.
- INV-4 Library entries stay bundler-agnostic and React Native safe: no `import.meta` outside `src/cli/`, no DOM or `window` access at module top level, browser-only code lives in `src/utils/dom/` (or `src/theme/`), and `src/api/auth-config.ts` imports nothing. Why: `./api`, `./api/auth-config`, `./hooks/permissions`, `./utils` and `./i18n` resolve to CJS under the `react-native` condition (`./auth` and the other entries have no such condition); the axios-free auth-config entry exists so the sign-in page does not load axios (#21). Check: `rg -n "import\.meta" src -g '!src/cli/**'`; `rg -n "^import" src/api/auth-config.ts` prints nothing.
- INV-5 Transport auth never loosens. `createHttpClient` defaults `withCredentials` to `false` (#6); the bearer header is set only when `getToken` returns a token; `createErrorInterceptor` throws an `ApiError` on every branch, rethrows cancelled requests raw, calls `onAuthError` only for 401 (a 403 never logs out) and excludes 403/503 from capture by default. Why: every CLI-generated service client relies on them. Check: `git diff <base> -- src/api/http-client.ts src/api/error-interceptor.ts` and the matching `*.test.ts` assertions are not weakened.
- INV-6 Transport retry stays idempotent-only: `IDEMPOTENT_METHODS` is get/head/options, `RETRYABLE_STATUSES` is 408/429 plus no-response, 5xx only with `retryServerErrors`, `Retry-After` capped by `MAX_RETRY_AFTER_MS`, and the retry interceptor is attached before the error interceptor. Why: retrying a POST or PATCH duplicates a write on the backend; after the error mapping the retry sees an `ApiError` and never fires. Check: `rg -n "IDEMPOTENT_METHODS|RETRYABLE_STATUSES|attachRetryInterceptor" src/api`.
- INV-7 `buildAuthConfig` stays aligned with user-management and the shared cookie. `COOKIE_TOKEN_TTL` and `COOKIE_REFRESH_TTL` equal the JWT lifetimes (`'43200'`, `'172800'`); the deployed config keeps `COOKIE_SECURE` true and `COOKIE_DOMAIN` set to `baseDomain`; the host-only insecure cookie applies only with `dev: true`; `narrowBaseDomain` defaults to `false` and never moves `COOKIE_DOMAIN`; the `/auth/token/` endpoints are unchanged. Why: a 300 s TTL refreshed on nearly every page load (#19); a wrong domain signs users out of every other app. Check: `git diff <base> -- src/api/auth-config.ts src/api/auth-config.test.ts`.
- INV-8 Permissions fail closed. `usePermissionsFrom` grants nothing until a user has loaded; `hasPermission` returns `false` for no user; superuser comes only from `is_superuser === true`; `normalizeCurrentUser` returns `null` for a malformed payload instead of a partial user; `useCurrentUser` keeps query key `['auth', 'me']` and `retry: false`. Why: apps gate routes on these; a truthy default opens modules to everyone during load. Check: read `src/auth/permissions.ts`, `src/hooks/permissions.ts`, `src/auth/current-user.ts` in the diff.
- INV-9 `createOrganizationLocale` is identity-scoped and race-safe. After every `await` it compares the captured `generation` before touching i18n or storage; storage writes go through `writeStorage`; the server overlay is merged over the bundled floor and restored by `clearActiveIdentity`. Why: an older language or the previous user's org terminology won after an async race (#27, #29, #7). Check: each new `await` in `src/i18n/organization-locale.ts` is followed by a `request !== generation` style guard.
- INV-10 Every key in `src/i18n/locales/common.en.json` exists, non-empty, in all seven `common.*.json`. A new language adds its JSON, a `commonResources` and `commonTranslations` entry, and `PLATFORM_LANGUAGE_INFO`; a renamed common key is a breaking change. Why: apps deep-merge these under the `common` namespace, so a missing key renders raw; `src/i18n/common-resources.test.ts` pins the key count. Check: `rg -c '"<key>"' src/i18n/locales/*.json` lists 7 files.
- INV-11 A release commit moves `version` in `package.json`, a new `## vX.Y.Z, <date>` section in `CHANGELOG.md` and `LIB_REF` in `src/cli/refs.ts` together; `REGISTRY_REF` advances only when `r/` changed. Agents never tag. Why: the release workflow runs `scripts/check-release-scaffold.mjs`, which fails when the tag, version, scaffold pin or registry pin disagree (#2, #3). Check: `git diff <base> -- package.json CHANGELOG.md src/cli/refs.ts`.
- INV-12 Registry items stay app-shaped and library-free: they import only `@/components/ui/*`, `@/lib/utils`, sibling files and npm deps declared on the item in `registry.json` (`dependencies`, `registryDependencies`), never `netix-frontend/*` or `react-i18next`. User-visible text is a prop with an English default (`labels`, `clearFiltersLabel`). Why: apps copy the file and own it; an undeclared import fails `shadcn add`. Check: `rg -n "^import" <changed registry file>` against its `registry.json` item.

## Quality checks

- Q-1 Coverage gates in `vitest.config.ts` never fall: 100% for `src` outside theme and cli, 90% for theme, cli and `registry/netix/components`. New logic ships a co-located `*.test.ts(x)` that asserts behaviour.
- Q-2 CLI scaffolding is additive: `insert*` functions in `src/cli/transforms.ts` add at anchors and are idempotent; nothing deletes or regex-replaces template app source beyond the `rewrite*` identity rewrites. A template change also updates the verbatim copy in `tests/fixtures/mini-template/`.
- Q-3 Code that the CLI writes into apps (`src/cli/service-files.ts`) is localized with `useTranslation`, and columns come from the OpenAPI spec (`src/cli/openapi.ts`), never from response rows.
- Q-4 Token changes edit `tokens/netix.tokens.json` only, with explicit light and dark values when they differ; status text uses `--status-*-foreground`, not the base colour (v2.2.1).
- Q-5 A `shadcn` version bump in `package.json` moves `SHADCN_VERSION` in `src/cli/refs.ts` and keeps the `deepmerge` overrides in `pnpm-workspace.yaml` passing `pnpm test:shadcn-merge`.
- Q-6 A rule change in the design system updates `docs/design-system/`; edit `docs/AGENTS.md`, never the `AGENTS.md` / `CLAUDE.md` symlinks.

## Cross-repo contracts

- Consumers pin a tag: frontend-template, universal-login, viz-ui and the other React apps under the NETIX-AI org, the React Native apps, and the nano demos. A change reaches them only after a release and their own pin bump, so the CHANGELOG entry must say what they must change.
- `buildAuthConfig`, the cookie TTLs and the token endpoints mirror user-management's JWT settings and envoy-ts-auth's `validateAuthConfig` (dev cookie needs envoy-ts-auth 2.0.2 or later).
- `services.json` (exported as `netix-frontend/services.json`) names each backend repo, its OpenAPI path, env var and `listEndpoint`. `loadManifest` validates the shape and `src/cli/services.test.ts` pins the key order with `user` first. A wrong `specPath` breaks `netix schema pull` in every app.
- `parseEnvelope` reads the backend error envelope `{status_code, messages}` plus DRF `detail` / `error`.
- `scripts/sync-template-components.mjs` copies registry sources into frontend-template; registry sources are canonical.

## Verify

- `pnpm install --frozen-lockfile` first.
- `pnpm exec vitest run <path/to/file.test.ts>` one test file; `pnpm test:coverage` for the gates.
- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`.
- `pnpm gen:tokens:check` after a token or generator change.
- `pnpm build && pnpm registry:build && git diff --exit-code -- dist r src/tokens/tokens.ts src/tokens/theme-init-snippet.ts src/tokens/style-names.ts` reproduces the CI drift gate.
- `pnpm test:shadcn-merge` after touching `tooling/shadcn-merge/` or the `shadcn` version.

## Do not flag

- Large diffs in `dist/`, `r/` and the generated `src/tokens` files that match a source change; `pnpm-lock.yaml` churn.
- `netix-frontend/*` self-imports inside `src/` (for example `src/hooks/permissions.ts`): tsconfig paths and vitest aliases resolve them to `src`.
- `tests/fixtures/mini-template/` contents, including its `.env` and deploy manifests: verbatim template copies, excluded from lint.
- `HANDLED_HTTP_STATUSES` dropping 400/403/404 and all 5xx from Sentry: intended noise policy.
- `createDevTokenManager` exported only from the react-native entry and the dev sign-in overlay with inline styles: deliberate.
- `envoy-ts-auth` pinned in devDependencies while the peer range is `*`: tests only need its types.
