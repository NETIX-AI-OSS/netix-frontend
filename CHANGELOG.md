# Changelog

## Unreleased

- presets (changed): `netix-frontend/presets/eslint` now also reports explicit `any`, `@ts-ignore` and
  `@ts-expect-error` without a description, empty `catch` blocks, `console` calls other than `warn` and
  `error`, and `==` or `!=` except against `null`. Unused variables are still errors, and a name that
  starts with `_` is now allowed. An app that spreads this preset must fix or suppress these when it
  upgrades.
- presets (changed): the preset uses top-level `await`, so load it with `import`; `require()` fails.
- registry (changed): `field` compares with `===`. Re-add it with `shadcn add @netix/field`, or the new
  preset reports its old line.

## v2.4.0, 2026-12-28

Minor release: the pieces apps copied from each other. Everything is new; no existing export,
default or preset changed, so an upgrade alone needs no code change and adds no lint failure.

- CLI: `LIB_REF` → `v2.4.0` so `netix init` scaffolds new apps on this release. `REGISTRY_REF` stays at
  `v2.3.0` because `r/` did not change.
- themes (added): `netix-frontend/themes` exports the 42 theme presets (`PRESET_THEMES`),
  `createThemeRegistry(defaultTheme)`, `isThemeAppearanceSetting` and `resolveThemeAppearance`. Each
  app keeps its own default theme. The raw files are at `netix-frontend/themes/<name>.json`. The
  palettes come from [tweakcn](https://github.com/jnsahaj/tweakcn) (Apache-2.0); the licence text is in
  `themes/LICENSE`.
- payment-notice (added): `netix-frontend/payment-notice` exports `resolveNoticePresentation`,
  `bannerMetrics`, `splitNoticeBody`, `localDateStamp` and `createDailyStamp`. Tones, copy and storage
  keys stay in the app. When you replace your own copy, expect these where it differed:
  - without a `presentation` block, severity follows `level` (`overdue` is `attention`;
    `overdue_critical` and `suspended` are `critical`; anything else is `advisory`), and an admin gets
    the daily modal from `overdue` up;
  - a `blocking` modal is not dismissable unless the server says so;
  - `height_scale` is clamped to 0.5 through 4, and fields of the wrong type take their default;
  - the base padding is 12px; pass `basePaddingPx` to keep another value.
- utils (added): `formatMinorAmount(minor, currency, { locale, source, currencyDisplay })` formats
  integer minor units without rounding. It returns `null` for an unknown currency, an unsafe integer,
  or a `source` other than `stripe` and `manual`.
- i18n (added): `createSessionLocale` binds `createOrganizationLocale` to one stored credential. The
  app passes `getStoredToken`, `loadUser` and `createRuntime`, and calls `refresh`,
  `checkCredential`, `organizationChanged`, `changeLanguage` and `clear` from its own events. Runtime caches move to the
  `<application>:locale:v2` namespace; queued language choices keep their address.
- presets (added): `netix-frontend/presets/eslint-design-system` is an opt-in guardrail for
  `components/ui`: raw colors, app imports and a missing focus style. It replaces
  `scripts/check-design-system.mjs` where that script checks only `components/ui`. It also reports
  `rgba()`, `hsla()` and `lab()`-family colors and `@/hooks` imports, which some copies let through,
  and it ignores comments.

## v2.3.0, 2026-12-27

Minor release: race-safe organization locale, logout that revokes the server session, seven platform
languages, and right-to-left registry components. No export was removed.

What to do on upgrade:

- An app that patches `netix-frontend` 2.2.1 for the organization-locale race can delete the patch
  and its `patchedDependencies` entry: the fix is in this release.
- Check that your auth backend serves `POST /auth/logout/` before you ship (see the first `api`
  entry). Tests that compare the whole `buildAuthConfig` result need the new key.
- Treat `null` from `refreshOrganizationLocale` as "nothing to apply", not as an error.
- Copied components do not change by themselves. Point the `@netix` registry in `components.json` at
  `v2.3.0` and run `netix add` again for the ones you want.

Changes:

- CLI: `LIB_REF` → `v2.3.0` so `netix init` scaffolds new apps on this release; `REGISTRY_REF` →
  `v2.3.0` because `r/` changed.
- api (changed): `buildAuthConfig` sets `LOGOUT_ENDPOINT: '/auth/logout/'`, also exported as a
  constant from `./api` and `./api/auth-config`. envoy-ts-auth 1.4.0 and later POSTs there on logout,
  and before a login replaces a session, so the backend can revoke the access token and blacklist the
  refresh token. The call is best-effort: a failure is logged and logout continues. Older
  envoy-ts-auth versions ignore the key. Until now logout only cleared that browser's cookies and a
  copied token kept working until it expired. The key is optional on the exported `AuthConfig` type,
  so a hand-written object still compiles, but add the key to it to get the revocation.
- i18n (fixed): `createOrganizationLocale` drops the result of a superseded request, including two
  requests for the same user, and writes stored preferences in order. A slow older response or write
  could bring back the previous language.
- i18n (fixed): `clearActiveIdentity`, a change of user or organization, and a change of language
  restore the bundled catalog. The previous organization's wording could stay on screen or show
  through `fallbackLng`.
- i18n (changed): `refreshOrganizationLocale` returns `null` when a newer request, a logout or an
  organization switch superseded it. It used to return the stale locale.
- i18n (changed): `refreshOrganizationLocale` renders the preferred language before the health check,
  so the bundled text follows the user's choice while the locale API is down.
- i18n (changed): when the locale API resolves to another language than the one requested, and the app
  bundles the requested one, the requested language stays on screen with its bundled text.
- i18n (changed): `createI18n` passes an explicit `supportedLngs` on to i18next, so a language outside
  the list falls back, and the document `lang` and `dir` follow the language that is displayed.
  `normalizeLanguage` also accepts underscore tags such as `pt_BR`.
- i18n (added): `PLATFORM_LANGUAGES`, `PLATFORM_LANGUAGE_INFO` (native name and direction) and the
  `PlatformLanguage` type, for `en`, `ar`, `fr`, `es`, `nl`, `de` and `ru`.
- i18n (added): `commonTranslations` and `commonResources` carry `fr`, `nl`, `de` and `ru`.
  `CommonLanguage` widens to all seven, so an exhaustive `Record<CommonLanguage, …>` needs the new
  keys.
- Peer ranges: `i18next` is now `>=25.7.0 <28` and `react-i18next` `>=15.7.0 <19`. The lower bounds
  are unchanged.
- cli (changed): `netix init` rewrites and renames the template's `app-ui-ingress-httproute.yaml`
  (Gateway API HTTPRoute). It no longer expects an Ingress manifest, but still rewrites one when an
  older template ref ships it.
- cli (changed): generated service pages take their text from `useTranslation` with English defaults,
  and format numbers and pagination for the active language. They pass the new DataTable pagination
  `locale` and `navigation` label. An older DataTable copy still compiles but ignores both, so update
  it to get localized page numbers.
- cli (fixed): new `orval.config.ts` entries write models to `app/client/gen/<service>/models`, so the
  API and model barrels no longer overwrite each other. Existing entries are left alone.
- cli (added): `netix init` runs the template's `sync:theme-init` script after the install, when the
  template has one.
- cli (changed): `SHADCN_VERSION` → `4.23.0`, the version `netix add` runs.
- registry (changed): spacing, alignment, corners and popup animations in `badge`, `button`, `dialog`,
  `field`, `popover`, `select`, `table` and `data-table` follow the text direction, so they mirror
  under `dir="rtl"`. Left-to-right layout is unchanged.
- registry `data-table` (added): `pagination.locale` formats page numbers and counts, and
  `labels.navigation` names the pagination landmark. The controls wrap inside narrow cards.
- registry `data-table` (changed): the default summary uses a hyphen, "Showing 1-10 of 95", instead of
  an en dash. Update tests that match the old text, or pass `labels.showingResults`.
- registry `ui/dialog`, `confirm-modal`, `form-modal` (added): `closeLabel` translates the close
  button; the default stays "Close".
- registry (fixed): composites install under the `components` alias configured in `components.json`
  instead of a fixed `@/components` path.

## v2.2.1, 2026-10-15

Bug-fix patch: the Nova palette's dark-mode gaps in the status ladder and the sequential ramp.

- CLI: `LIB_REF` → `v2.2.1` so `netix init` scaffolds new apps on this release. `REGISTRY_REF`
  stays `v2.1.0`: `r/` has not changed since.
- tokens (fixed): `--status-neutral` was `oklch(0.43 0.012 247)` in both modes, 2.16:1 on the
  dark card and 1.95:1 on muted. Dark is now `oklch(0.54 0.012 247)` (3.47:1 / 3.12:1, and
  `--text-inverse` on a solid neutral stays 4.77:1), and `--status-neutral-foreground` has its own
  dark text ink, `oklch(0.72 0.012 247)` (7.07:1 / 6.37:1).
- tokens (fixed): every `--status-*-foreground` aliased its base, so dark status text was
  3.00-4.71:1 on the card, muted panel or its own surface. Each now has a dark value at
  6.08-8.63:1. The light values also failed AA on muted or the surface (warning 3.26-3.72:1) and
  are now a darker step at 5.03-6.17:1, so light status text renders slightly darker.
- tokens (fixed): `--status-{success,warning,danger,info}-border` kept their light pastels in
  dark (10:1 on the card, brighter than the ink). Dark borders are hairlines at 1.83-2.06:1.
- tokens (fixed): `--chart-sequential-1..5` had no dark values, so in dark step 1 was the
  brightest swatch (14.73:1 on the card, falling to 2.85:1 at step 5) and heatmaps read
  inverted. The dark ramp runs `oklch(0.29 0.02 241)` → `oklch(0.77 0.12 241)` (1.24:1 rising to
  8.58:1), so low is dim and high is bright in both themes.
- Unchanged: the success/warning/danger/info base colours. They are the fill colour that carries
  white on-solid ink (4.85-5.25:1) and already clear 3:1 on the dark card and muted panel. Read
  status text from `text-status-*-foreground`, not the base; the design-system docs now say so.

## v2.2.0, 2026-09-28

Minor release: the launcher at the domain root, an axios-free `api/auth-config` entry, access
cookies that live as long as the access JWT, and WAF-safe upload filenames.

- CLI: `LIB_REF` → `v2.2.0` so `netix init` scaffolds new apps on this release. `REGISTRY_REF`
  stays `v2.1.0`: `r/` has not changed since.
- api (changed): `buildAuthConfig` sets `LAUNCHPAD_PAGE_URL` to `https://<baseDomain>/` instead of
  `https://launchpad.<baseDomain>/`. The launcher moved to universal-login's root page, which shows
  it once the user is signed in, so a sign-in with no `?continue=` lands there. universal-login
  already overrides both URLs to its own origin; every other app picks the new URL up on upgrade.
- api (added): a `netix-frontend/api/auth-config` entry that exports `buildAuthConfig` and the
  canonical auth constants alone. `./api` bundles them with `createHttpClient` in one module graph,
  so a page that only needs the config, universal-login's sign-in page, loaded axios (~14 kB
  gzip) as well. The new entry imports nothing. `./api` still exports the same names.
- api (fixed): `COOKIE_TOKEN_TTL` is `'43200'` (12 h) instead of `'300'` (5 min), the lifetime of
  the access JWT it carries (user-management `TOKEN_LIFETIME_MINS` 720). The client threw a
  still-valid token away every 5 minutes and refreshed on nearly every page load. At the boundary
  an expired token fails verify and `reviveToken()` refreshes it silently, so the worst case is one
  extra round-trip, not a sign-out. `COOKIE_REFRESH_TTL` already matched at `'172800'`.
- utils (added, fixed): `toSafeUploadFilename(name)` and `FALLBACK_UPLOAD_FILENAME`, exported from
  `./utils` so the React Native apps can use them too. `uploadStaticFile` and `uploadFile`
  (`./utils/dom`) now send the multipart `filename=` through it. The edge WAF (OWASP CRS 920120)
  refused any upload whose filename held `" ' ; = \` or their percent-escapes with a 403 before
  it reached static-service, e.g. "Quotation for Children's City.pdf". static-service stores the
  file under the separate `name` field, which keeps the original name, so only the multipart
  filename changes.

## v2.1.0, 2026-09-15

Minor release: dev sign-in on any host, `netix init` on the template's newest tag, restored SWR
and react-native exports, `narrowBaseDomain`, `usePermissionsFrom`, and registry fixes.

- CLI: `LIB_REF` → `v2.1.0` so `netix init` scaffolds new apps on this release; `REGISTRY_REF` →
  `v2.1.0` because `r/` changed (`ui/select`, `ui/dialog`, `data-table`, `empty-state`). The
  template is no longer pinned here: `netix init` resolves frontend-template's newest tag at run
  time.
- cli (changed): `netix init` scaffolds from frontend-template's newest `vX.Y.Z` tag, resolved
  at run time from the repo's tag list (numeric order, so `v1.10.0` beats `v1.9.0`), instead of
  the `TEMPLATE_REF` pin in `src/cli/refs.ts`, which is gone. A template release no longer needs
  a library release to be scaffolded from, and the pin can no longer go stale. `--template-ref`
  still overrides, `--template-path` still copies a local checkout, and the resolution happens in
  the same pre-prompt preflight that checked reachability before, so a missing gh, a bad ref or a
  template with no release tag still fails before any question is asked.
- api (changed): `buildAuthConfig` with `dev: true` scopes a plain host-only session cookie to
  the page the dev server is opened on, `COOKIE_DOMAIN: ''`, `COOKIE_SECURE: false`, and
  `BASE_DOMAIN` / `CURRENT_APP_DOMAIN` set to `hostname` (default `localhost`), instead of
  pinning `Domain=localhost` and `Secure`. A browser drops a cookie whose `Domain` does not match
  the page host, and stores a `Secure` cookie only in a secure context, so a dev server opened on
  `127.0.0.1` or at a VM address (`http://10.0.0.1:3003`) could never keep its session: sign-in
  succeeded and the prompt came straight back. Deployed output is unchanged, and the exported
  `COOKIE_SECURE` constant still carries the deployed value. Requires envoy-ts-auth ≥ 2.0.2,
  which writes `SameSite=Lax` for `COOKIE_SECURE: false`; older versions
  stamp `SameSite=None`, which browsers reject without `Secure`, bump envoy-ts-auth first, or
  localhost sign-in breaks too. Apps no longer need to override the dev fields after the call.
- api (restored, react-native only): `createDevTokenManager` is exported again from `./api`, but
  only through its `react-native` export condition, which now resolves to a new
  `dist/api.native.cjs` (`./api` plus the dev-token manager). v2.0.0 removed the manager because
  `createDevLoginPrompt` supersedes it, true on the web, where a real form can be mounted and
  credentials stay out of `.env`; React Native has no DOM, so `createDevLoginPrompt` is a silent
  no-op there (`src/api/dev-login.ts` reads `globalThis.document`) and the three Expo apps had no
  local-dev path at all. The web `./api` surface is unchanged: `createDevTokenManager` is _not_
  exported from `dist/api.js` / `dist/api.cjs`.
- api (restored): `createSwrOnErrorRetry`, `computeSwrBackoffDelayMs`, `isRetryableSwrError` and
  `SWR_MAX_RETRIES` are exported from `./api` again, unchanged from v1.0.2 along with their
  tests. v2.0.0 removed them on the premise that the fleet had standardised on TanStack Query,
  but four of the five apps on v2 fetch through SWR and each rebuilt the same policy locally
  (~211 LOC across `prism-ui`, `launchpad-ui`, `user-profile-ui` and `user-management-ui`; the
  last two are byte-identical). `createQueryRetryPolicy` remains the policy for TanStack Query
  apps, this only stops SWR apps from having to re-derive one.
- No new dependency: `swr-retry` imports nothing from `swr` (it is composed from `errors`,
  `predicates`, `retry` and `retry-after`), and the `swr` peer is already optional in
  `peerDependenciesMeta`.
- api (added): `buildAuthConfig` takes an opt-in `narrowBaseDomain` option. envoy-ts-auth's
  `validateAuthConfig` rejects a `CURRENT_APP_DOMAIN` that is not `BASE_DOMAIN` or exactly one
  level below it, so every app deployed at `*.nano.netixai.dev`, two levels down, had to
  hand-patch `BASE_DOMAIN` after the call. With the option set, `BASE_DOMAIN` becomes the host's
  own parent when that parent still sits under `baseDomain`, and stays `baseDomain` otherwise
  (a one-level host, or a hostname from a different domain). `COOKIE_DOMAIN`, `LOGIN_PAGE_URL`
  and `LAUNCHPAD_PAGE_URL` keep deriving from `baseDomain`, so the session stays shared
  fleet-wide; only the redirect-allowlist root moves. Default is `false`: existing callers are
  unaffected.
- Repository: added `.github/CODEOWNERS` (`* @prafiles`), so every pull request here gets a
  review request automatically. No code change.
- CLI: `SHADCN_VERSION` → `4.21.0`. `netix add` runs `pnpm dlx shadcn@<version>` inside the
  scaffolded app, so it should match what frontend-template pins; it had been left on `4.19.1`
  while the template moved to `4.21.0`. The `tests/fixtures/mini-template` copy of the template's
  `package.json` is moved with it so the fixture stays verbatim.
- hooks (added): `usePermissionsFrom(user, isLoading?)`, the permission state `usePermissions`
  exposes, over a user the caller fetched by any means. `usePermissions` is now this hook plus
  `useCurrentUser`, so its behaviour is unchanged. Exported from `./hooks` and, additionally, from
  the new `./hooks/permissions` subpath: `./hooks` statically imports `@tanstack/react-query`
  (through `useCurrentUser`), so the four v2 apps that fetch through SWR cannot import that entry
  at all. The new subpath's bundle imports neither `@tanstack/react-query` nor `envoy-ts-auth`.
  No new dependency.
- registry `ui/select` (fixed): a closed `Select` shows the chosen item's **label**, not its raw
  value. `Select` was a bare re-export of `SelectPrimitive.Root`, and Base UI cannot know the
  label while `SelectContent` is unmounted, so every closed select rendered the enum
  (`active`, `__all__`). `Select` now derives the value→label map from the `SelectItem` children
  the caller already wrote; an explicit `items` prop still wins and skips the walk. No call-site
  change.
- registry `ui/dialog` (added): `DialogBody`, the scrollable middle region. `DialogContent` is a
  bounded column (`max-h-[85dvh]`, `flex flex-col`, `overflow-hidden`) and header/footer are
  `flex-none`, so long dialog content scrolls inside the dialog instead of growing it past the
  viewport.
- registry `data-table` (fixed): `headerClassName` and `cellClassName` no longer _replace_ the
  default background. A column passing only alignment (`text-end`) silently lost its `bg-card`
  fill, because the default was written as `headerClassName || 'bg-card'` (and
  `!rowClassName && !cellClassName && 'bg-card'`). The default is now listed first and
  tailwind-merge lets a column that really does pass a background still override it.
- registry `data-table` (fixed): column pinning offsets use `inset-inline-start` /
  `inset-inline-end` instead of physical `left` / `right`, so an end-pinned column sticks to the
  correct edge in Arabic.
- registry `data-table` (fixed): `column-filter` renders no `PopoverTrigger` at all for a
  sort-only column (`{ key: '', sort }`). The `!!key` guard used to sit _inside_ the trigger, so
  every sort-only header carried an empty, unnamed button, a zero-size tab stop that opened a
  popover whose actions all returned early.
- registry `data-table` / `empty-state` (fixed): the empty message is placed by layout instead of
  by a fixed `mt-32` plus `sticky inset-0`. The scroller is a column flex box and the message
  block claims the leftover height (`flex-1`, `min-h-40`), so it centres in the body whatever the
  table's height.
- registry `data-table` (fixed): the rows-per-page picker is hidden when `pageSizeOptions` offers
  a single value, a control that cannot do anything.

These five fixes were already carried locally by `user-management-ui` and `prism-ui` under
"LOCAL EDIT (re-apply on re-add)" comments; folding them in lets those apps drop the markers on
their next `--overwrite` re-add. App-specific parts of those copies (prism's Rhea-theme radius
override and its empty-header spacer rule) are deliberately **not** folded in.

## v2.0.3, 2026-09-04

Bug-fix patch (organisation locale replacing the bundled catalogue).

- i18n (fixed): `applyEffectiveLocale` merges the organisation's effective locale over the app's
  bundled catalogue instead of replacing it. Server values win per key; bundled text is the floor
  for keys the server catalogue does not carry yet (e.g. keys added in a design-system merge the
  backend has not caught up on); a key dropped server-side reverts to its bundled value on the next
  refresh instead of keeping the stale server value. Forward-port of the v1.0.3 fix (#5) onto v2.
- CLI: `LIB_REF` → `v2.0.3` so `netix init` scaffolds new apps on this release (with the locale
  fix); `TEMPLATE_REF` → `v1.0.1` for the matching frontend-template tag. `REGISTRY_REF` stays
  `v2.0.1`, the `r/` registry is byte-identical.

## v2.0.2, 2026-09-03

Makes the `netix` CLI work when installed. Every released copy of it was inert: the bin entry
guarded on `process.argv[1]?.endsWith('cli/index.js')`, but npm installs the bin as a symlink at
`node_modules/.bin/netix`, so the guard was false and the process exited 0 having printed
nothing. `npx github:NETIX-AI-OSS/netix-frontend#v2.0.1 init my-app` did nothing at all.

- `src/cli/index.ts`: the entry check resolves `process.argv[1]` through `realpathSync` and
  compares it to `import.meta.url`, so it holds for a direct `node dist/cli/index.js`, for the
  `.bin` symlink and for a global install. Covered by unit tests and by one that spawns the
  built bin through a symlink, which is the case that was missing.
- `LIB_REF` and `REGISTRY_REF` deliberately stay at `v2.0.1`. The importable surface and `r/`
  are byte-identical at both tags, and holding them keeps a scaffold's lockfile matching the
  template's exactly instead of re-resolving on first install.

## v2.0.1, 2026-09-03

Fixes the template ref `netix init` scaffolds from. v2.0.0 pinned `template-v2.0.0`, a tag that
never existed in `NETIX-AI/frontend-template`, so `init` failed at the template download with a 404. The template now carries ordinary semver tags and versions independently of this package
instead of mirroring its number behind a `template-` prefix.

- `src/cli/refs.ts`: `TEMPLATE_REF` is `v1.0.0`. `LIB_REF` and `REGISTRY_REF` move to `v2.0.1`
  so scaffolds inherit the release they were cut from. No registry, token or runtime change -
  `r/` and the importable surface are byte-identical to v2.0.0.

## v2.0.0, 2026-09-03

The platform release: the library shrinks to the contract that must never drift per-app, and
everything component-shaped moves to a copy-in registry. Apps pinned to v1 tags are unaffected
until they bump; the migration table lives in `docs/design-system/migration-guide.md`.

Breaking:

- Removed exports: `./hooks`, `./hooks/router`, `./ui`, `./ui/*`, `./ui/styles.css`,
  `./ui/styles-notokens.css`, `./ui/theme`. Hooks and composites now install from the @netix
  registry (`shadcn add @netix/<item>`); primitives come from the official shadcn registry
  (base-nova). ThemeProvider moved to the new `./theme` entry.
- Nova token migration: the token set is the frontend-template design foundation -
  `--primary`/`--tint`/`--typeface-*`/`--type-*-size`/`--space-*`/`--status-*`
  (success/warning/danger/info/neutral × base/foreground/surface/border)/`--chart-*` ramps.
  The `--brand-*` scale, the 8×5 status ladder, elevation/motion shorthands, density switch and
  Inter references are gone. `statusColor()` speaks the Nova names and slots.
- No precompiled component CSS: `dist/ui/*` no longer exists, and Tailwind v3 apps no longer
  scan this package's dist in `content` globs. The new `./styles.css` is a Tailwind v4 SOURCE
  (tailwindcss + tokens + vendored shadcn variants sheet + enter/exit animation utilities +
  app-shell base) compiled by the consuming app.
- `src/utils` no longer exports the legacy `STATUS_COLORS` hexes.
- The fleet data layer standardizes on TanStack Query: the SWR retry helpers
  (`createSwrOnErrorRetry`, `computeSwrBackoffDelayMs`, `isRetryableSwrError`,
  `SWR_MAX_RETRIES`) are removed, `createQueryRetryPolicy` is the canonical policy, and
  CLI-scaffolded orval blocks generate `client: 'react-query'` hooks. `init` also writes a
  self-contained module page per selected service (`app/modules/<key>/` + one registry line -
  a paginated `@netix/data-table` over the service client; delete the folder and line to remove
  it). Each page opens on that service's `listEndpoint` from `services.json`, a real collection
  route, so a scaffolded module renders rows instead of a 404 on the service root. `init` and
  `service add` write pages whose columns are read from the service's OpenAPI spec, field
  names, order and per-type formatting (dates, booleans, numbers) come from the contract, so the
  table keeps its header row, widths and shape while the first page loads and when the collection
  comes back empty. Both commands pull schemas before writing the pages; with `--no-schemas` the
  page falls back to inferring columns from the first row and says so in a comment. The pages
  render the registry DataTable, column pinning, per-column
  filters, sized columns, skeleton/overlay loading and empty states, rather than a bare
  `ui/table`. frontend-template ships that component and its closure, so scaffolding stays
  offline: `netix init` never fetches from the registry. `pnpm sync:template <path>` refreshes
  the template's copies (and `sync:template:check` gates drift) as the first step of a release.
- The registry table stack moved off the `@tanstack/react-table/legacy` v8 compat adapter to the
  native TanStack Table **v9** API. `data-table`, `column-filter` and `pagination-controls` now
  take v9 types, and the new `@netix/table-features` item exports `dataTableFeatures`, the
  feature set they are all typed against, v9 types are feature-conditional and `TFeatures` is
  invariant, so the set is part of the contract. Consumers swap `useLegacyTable({ ...,
getCoreRowModel: getCoreRowModel() })` for `useTable({ features: dataTableFeatures, ... })`,
  `LegacyColumnDef<TData>` for `ColumnDef<typeof dataTableFeatures, TData>`, and
  `table.getState().pagination` for `table.state.pagination`. Apps that already copied these
  components keep their v8-adapter versions until they re-add them.

- peerDependencies pruned to the surviving surface: all `@radix-ui/*`, `@tanstack/react-table`,
  `react-hook-form`, `react-router`, `sonner` and `lucide-react` peers are gone (registry items
  declare them per-item instead).

Breaking (tokens):

- `--tint`/`--tint-foreground` are removed. Their values move to `--accent`/`--accent-foreground`,
  so menu highlight states use shadcn's own token name and the base-nova components need no
  rewrite to stay on-brand.
- The previous high-contrast `--accent` (near-black light / near-white dark) is renamed
  `--primary-2`/`--primary-2-foreground`. It backs the workspace sidebar's active nav item.
- Migration: replace `bg-tint`/`text-tint-foreground` with `bg-accent`/`text-accent-foreground`;
  anywhere you relied on `bg-accent` for a high-contrast inverted surface, switch to
  `bg-primary-2`/`text-primary-2-foreground`.

Added:

- `netix` CLI (`bin`, zero runtime deps): `init` scaffolds from frontend-template with
  interactive service selection, per-service client/orval/env fanout, gh-based schema pull,
  install/codegen post-steps, and the scaffold commit last, so the pulled schemas and
  `pnpm-lock.yaml` land inside it and a fresh app starts with a clean tree; the scaffold sets
  the base domain in the committed `.env` (tracked, like every deployed NETIX frontend, CI's
  bare `docker compose build` resolves the deploy inputs from it); `add` wraps the pinned
  shadcn CLI for @netix items; `service add` retrofits
  the same per-service wiring into an existing app (additive and idempotent, re-adding a
  wired service only refreshes its spec and client, app-owned files are never overwritten);
  `schema pull` refreshes OpenAPI specs per `services.json` (new root manifest, also
  exported) for one, some (comma- or space-separated) or every wired service, detected from
  `orval.config.ts`, so a service whose first pull failed is still found, and runs
  `pnpm generate:client` afterwards (`--no-generate` to skip).
- `services.json` covers every NETIX-AI backend with a public API (user, asset, cafm, data,
  gateway, ml-engine, notification, report, simulator, stormbreaker, tag, update, vision-ai,
  visualization), pinned to the canonical `NETIX-AI/*` repos, the old 4T5Labs org survives
  only as a GitHub redirect. The user service is no longer a choice: every app authenticates,
  so `init` always wires it, as a client only, never a module page (the template's access
  pages are its UI).
- The @netix shadcn registry: sources under `registry/netix/`, built to committed `r/`,
  served from raw.githubusercontent by tag. Hooks and composites ported to the base-nova
  Base UI primitives; the ten NETIX-customized canon primitives ship as `@netix/<name>`
  registry:ui items (composites depend on those, never on stock). The app shell
  (layout/sidebar/topbar/recipes/auth wiring) is template scaffolding, never a registry item.
- `./theme` (dataset-aware ThemeProvider), `./styles.css`, `./tokens.css`, `./theme-init.js`,
  `./services.json` exports.
- `api`: canonical auth config, `buildAuthConfig` derives the login page (universal-login at
  the domain root), launchpad, cookie scope and auth base URL from the one base-domain input,
  with `ON_LOGIN`/`ON_LOGOUT` passthrough, replacing seven drifted per-app `authConfig.ts`
  copies. `COOKIE_SECURE` stays true on localhost (envoy-ts-auth hard-codes `SameSite=None`,
  which browsers only accept with `Secure`; dev is Chrome/Firefox).
- `api`: `createDevLoginPrompt`, a headless `window.prompt`-based sign-in for local
  development that stores real staging tokens through the app's `/user-api` proxy via
  envoy-ts-auth's `ON_LOGOUT`/`ON_LOGIN` hooks; no login page, no UI, no credentials in
  `.env`. It supersedes the dev-token manager (`createDevTokenManager` and the `devTokens`
  client option are gone), and CLI-scaffolded service clients now pass the app's
  `getAccessToken` seam so requests carry the session bearer.
- Date kernel helpers promoted to the public `utils` surface (`startOfDay`, `endOfDay`,
  `startOfHour`, `startOfMonth`, `subDays`, `subHours`).

Added (tokens + theme):

- **Design styles.** The token layer now carries a second, shape-only axis alongside light/dark.
  `tokens/netix.tokens.json` gained a `styles` map whose entries generate `[data-style='<name>']`
  blocks in `tokens.css` and `vars.css`; the default style also answers to a bare `:root`, so an
  app that never sets the attribute is unaffected and a nested `[data-style]` can switch back.
  Two styles ship: **nova** (the existing look, byte-identical) and **rhea** (shadcn's Rhea -
  pill controls and softer panels; see `user-profile-ui` for the same aesthetic hand-rolled).
  A style re-points semantic _shape aliases_ only, never the palette, the radius scale or type:
  `--radius-control{,-sm,-xs}`, `--radius-field`, `--radius-surface`, `--radius-panel`, `--radius-item{,-sm}`,
  `--radius-indicator` and `--control-px{,-xs,-lg}`. The radius aliases are declared in `@theme`,
  so `rounded-control` / `rounded-surface` / `rounded-panel` / `rounded-item` exist as ordinary
  Tailwind utilities (corner and side variants included).
- `ThemeProvider` gained the second axis: `style` / `setStyle`, persisted under `netix-style`
  (`STYLE_STORAGE_KEY`) and applied as `data-style` on `<html>`, with `defaultStyle` /
  `styleStorageKey` props and `data-default-style` / `data-style-key` dataset defaults, mirroring
  the theme axis exactly. `STYLES` and the `Style` type are exported from `netix-frontend/theme`;
  `STYLE_NAMES` from `netix-frontend/tokens`. A stored value that is not a shipped style is
  ignored. `theme-init.js` applies the style before first paint, so there is no flash.
- Generated file: `src/tokens/style-names.ts` (added to the CI drift gate).

Changed (registry):

- Primitives and composites now express radius through the shape aliases instead of literal
  `rounded-lg` / `rounded-md` / `rounded-xl`, which is what lets a style switch at runtime. Nova
  keeps every previous value; `fancy-combobox`'s trigger moves from `rounded-md` to
  `rounded-control` so it matches `input` and `select` (a 2px correction).

- `data-table` drops its surface border: the table is its own card-coloured block (header,
  rows, footer) that pages render directly beneath their summary, with no wrapper card. The
  clear-filters action no longer floats in the middle of the empty body, with the pagination
  footer on it sits beside the result summary, through the new `leadingContent` slot on
  `PaginationControls`; without a footer it stays under the empty state.

Changed (cli):

- **`netix init` asks for the dev server port** (after the base domain; default `5174`, the template's
  own port; also settable with `--port`). The answer replaces that port in `vite.config.ts`,
  `docker-compose.yaml` and the `Dockerfile`, so `pnpm dev` and the dev container agree.
- **A generated service page is now an ordinary page.** `app/service-pages/` is gone, with it
  the `SERVICE_PAGES` registry, the `/workspace/services/:service` resolver route and the
  `app/pages/service-page.tsx` that dispatched on the key. `init` and `service add` now write
  `app/pages/<key>.tsx` and the same three lines a hand-written page needs: a `lazy.ts` export
  (`netix-pages:insert`), a `<Route>` in `app/main.tsx` (`netix-routes:insert`) and a
  `NAVIGATION` entry in `app/lib/navigation.ts` (`netix-nav:insert`). One page convention
  instead of two, and adding or deleting a page is the same operation either way.
  `app/lib/navigation.ts` is the single page registry again: `NavPage` gained `label` and
  `description` (for pages named after a service, whose proper nouns are not translated),
  resolved through the new `navLabel` / `navDescription` helpers, and the breadcrumb, ⌘K
  search and sidebar special cases for service pages are gone. Routes are `/workspace/<key>`,
  no longer `/workspace/services/<key>`.
- `service add` no longer retrofits apps built on the pre-v2 `app/modules` registry; the
  legacy-module bridge is removed. Such an app fails with a missing-anchor error naming the
  file to fix.
- Scaffolded service pages open with the template's `OverviewBanner` + `StatTile` summary
  (total records, rows on this page, current page) and render the DataTable directly beneath it
  - no card wrapper, no border, with a default page size of 10 (`PAGE_SIZE`) and 10/25/50/100
    page-size options. The template's built-in `demo` page follows the same composition.
- **One agent guide per scaffolded app.** The guide is a single file at `docs/AGENTS.md`;
  the root `AGENTS.md` and `CLAUDE.md` are symlinks to it, so agent tooling still auto-loads
  it and there is nothing to keep in sync. `init` rewrites the template's identity in
  `README.md` and `docs/AGENTS.md` (was `README.md`, `CLAUDE.md` and `AGENTS.md`).

Changed (data-table):

- The panel is a flex column instead of an absolutely-positioned scroller over a footer.
  A fixed-height `DataTable` with `pagination` used to hide its own footer underneath the
  table; now the scroller takes the leftover space and the footer sits below it.
- `loadingMode="overlay"` no longer paints a fake four-column skeleton grid inset by 12 px
  inside the table. It dims the real rows edge to edge, a `bg-background/55` scrim sized to
  the scroller, so it covers the full table area and stays put while the rows scroll under
  it, with a single centred spinner pill. The new `loadingLabel` prop names it
  (default `Loading`); `LoadingComponent` still replaces the whole indicator.

Changed (hooks):

- `useUrlPagination` defaults `pageSize` to 10 (was 25), the platform's table default. 25 was
  never one of the footer's default rows-per-page options, so the select had no matching entry.

Changed (api):

- `createDevLoginPrompt` mounts a real sign-in form instead of calling `window.prompt`. A native
  dialog is invisible to password managers, nothing to autofill, nothing offered to save, and
  the password visible while typing. The overlay is a dependency-free `<form>` with
  `autocomplete="username"`/`"current-password"` fields and a submit button, the shape every
  manager recognises, so credentials get saved on the first sign-in and autofilled after
  (`navigator.credentials.store` asks Chromium outright; `http://localhost` is a secure context,
  so saving works there). Failed sign-ins report inline instead of re-opening a dialog. The
  `open`/`close` contract is unchanged, `auth-init.ts` needs no edit, but `close` now really
  unmounts rather than being a no-op.

## v1.0.2, 2026-08-26

Fleet-wave feedback patch (viz-ui adoption).

- api: transport retry no longer retries 5xx by default. Several donors did retry 5xx (viz, cafm,
  asset, template, prism, technician), those apps pass `retry: { retryServerErrors: true }` to keep
  their behavior; the conservative default protects the apps whose transports never retried 5xx and
  keeps one-shot-error test mocks honest.
- ui: `netix-frontend/ui/theme` deep entry so ThemeProvider/useTheme are reachable without the
  barrel (which forces every optional peer to resolve).

## v1.0.1, 2026-08-25

Pilot-feedback patch (frontend-template + value-nano-ui adoptions).

- ui: every primitive and composite is also its own entry point (`netix-frontend/ui/<name>`), so apps without an optional peer never resolve it.
- ui: `ui/styles-notokens.css`, component classes only, for v4 apps that already import `tokens/tokens.css`.
- api: canceled requests pass through `createErrorInterceptor` untouched and are never retried by the SWR/react-query policies.
- tokens: `theme-init.js` honours `data-theme-key` / `data-default-theme` on `<html>`; `themeInitSnippet` export for single-file builds; `tokens/theme-only.css` compile-time contract.
- i18n: optional `LocaleRuntimeLike.checkHealth` + `healthGate`; `organization_default_language` joins the boot precedence.
- utils: `formatCurrency`.

## v1.0.0, 2026-08-25

First release: the fleet's shared code coalesced into one AGPL package with committed `dist/`.

- **api**, `createHttpClient` + orval `createMutator`; one `ApiError` (`statusCode`, `messages[]`,
  `retryAfterMs`, plus `status`/`errorMessage` compat aliases); envelope parser normalizing every
  fleet `messages` shape; throwing error interceptor (403 in-app, 401 no-op with `onAuthError` hook);
  idempotent-only retry with Retry-After; swr/react-query retry policies; Sentry beforeSend chain;
  dev-token manager.
- **hooks**, prop-driven `useFilters`/`usePagination`/`useTabs`/`useTimeRange`,
  `useIsMobile`, `useResizeObserver`, `useDelayedLoading`, fail-closed `usePermissions` +
  `PermissionGate`; react-router bindings under the separate `hooks/router` entry.
- **utils**, bundled `cn`; the fleet date module on a private date-fns-shaped kernel (four
  technician-app date bugs fixed, typo alias kept deprecated); formatters; collection helpers;
  `STATUS_COLORS`. DOM-only download/upload and `lazyWithRetry` under `utils/dom`.
- **i18n**, `createI18n` bootstrap, org-locale runtime (+ `clearActiveIdentity`), shared `common`
  namespace (en/ar/es).
- **ui**, 33 Gen-B shadcn primitives (viz dialog guard, scoped `useFormState`, typography h1 fix)
  and tier-2 composites: react-table v9 `DataTable` stack, combobox pair, `TreeView`, RHF form glue,
  modals, `Toaster`, `LoadingState`; `ThemeProvider` + pre-paint theme-init under the single
  `netix-theme` key; one precompiled `ui/styles.css`.
- **tokens**, `netix.tokens.json` → generated `tokens.css` (v4 `@theme`), v3 `preset`, `vars.css`,
  `theme-init.js`, typed JS access; brand re-anchored on `#196796`; Okabe-Ito chart ramp; Archivo
  woff2 faces shipped from the package.
- **presets**, shared eslint (base + strict), tsconfig, prettier.

Known deliberate deltas for adopters are listed per-PR; the headline ones: Sentry drops 400/403/404
by default, retry families converge, brand hue/radius shift in viz/prism, theme storage key resets
once, swr retry count is exactly 3.
