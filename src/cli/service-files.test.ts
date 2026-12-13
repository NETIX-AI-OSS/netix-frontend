// @vitest-environment node
import { readFileSync } from 'node:fs'

import {
  buildDevUpstreamEntry,
  buildEnvApiEntry,
  buildLazyPageEntry,
  buildNavEntry,
  buildOrvalBlock,
  buildRouteEntry,
  buildServiceClient,
  buildServiceClientTest,
  buildServicePage,
} from './service-files'
import { loadManifest } from './services'

const manifest = loadManifest()
const cafm = manifest.services.cafm!

it('generates a client wired to ENV and the app auth seam, never import.meta.env', () => {
  const out = buildServiceClient('cafm')
  expect(out).toContain("import { ENV } from '@/config/env'")
  expect(out).toContain("import { getAccessToken } from '@/lib/auth'")
  expect(out).toContain('export const CAFM_SERVICE_BASE_URL = ENV.api.cafmService')
  expect(out).toContain("clientName: 'cafm-service'")
  expect(out).toContain('getToken: getAccessToken,')
  expect(out).toContain('export const httpCafmServiceClient = createMutator(AXIOS_INSTANCE)')
  expect(out).not.toContain('import.meta.env')
  expect(out).not.toContain('localhost')
})

it('generates a client test targeting the generated client file', () => {
  const out = buildServiceClientTest('cafm')
  expect(out).toContain("from './http-cafm-service-client'")
  expect(out).toContain("context: { client: 'cafm-service' }")
})

it('generates an orval block pointing at the generated client and schema', () => {
  const out = buildOrvalBlock('cafm')
  expect(out).toContain("client: 'react-query'")
  expect(out).toContain("'cafm-service': {")
  expect(out).toContain("input: './schema/cafm-service.yaml'")
  expect(out).toContain("target: './app/client/gen/cafm-service/index.ts'")
  expect(out).toContain("schemas: './app/client/gen/cafm-service/models'")
  expect(out).toContain("path: './app/client/http-cafm-service-client.ts'")
  expect(out).toContain("name: 'httpCafmServiceClient'")
})

it('generates the env and upstream entries from the manifest subdomain', () => {
  expect(buildEnvApiEntry('cafm', cafm)).toBe(
    "      cafmService: serviceUrl('cafm.api', '/cafm-api'),\n",
  )
  expect(buildDevUpstreamEntry('cafm', cafm)).toBe(
    "    '/cafm-api': `https://cafm.api.${baseDomain}`,\n",
  )
})

it('generates a paginated @netix/data-table service page using active locale and collection endpoint', () => {
  const out = buildServicePage('cafm', cafm)
  expect(out).toContain("import { AXIOS_INSTANCE } from '@/client/http-cafm-service-client'")
  expect(out).toContain(
    "import { DataTable, type DataTableColumn } from '@/components/composites/data-table'",
  )
  expect(out).toContain('export default function CafmPage()')
  expect(out).toContain(`const LIST_ENDPOINT = '${cafm.listEndpoint}'`)
  expect(out).toContain("queryKey: ['cafm-service', LIST_ENDPOINT, pagination, filters]")
  expect(out).toContain('limit: pagination.pageSize')
  expect(out).toContain('offset: pagination.pageIndex * pagination.pageSize')
  expect(out).toContain('heightAuto')
  expect(out).toContain('columnPinning: { start: columns[0]?.id ? [columns[0].id] : [], end: [] }')
  expect(out).toContain('i18n.resolvedLanguage ?? i18n.language')
  expect(out).not.toContain('import.meta.env')
  expect(out).not.toContain('@tanstack/react-table/legacy')
  expect(out).not.toContain("from '@/components/ui/table'")
})

it('builds columns from the schema, independent of the rows', () => {
  const out = buildServicePage('cafm', cafm, [
    { field: 'name', kind: 'text' },
    { field: 'is_active', kind: 'boolean' },
    { field: 'created_on', kind: 'date' },
  ])
  expect(out).toContain("{ field: 'name', kind: 'text' },")
  expect(out).toContain("{ field: 'is_active', kind: 'boolean' },")
  expect(out).toContain("{ field: 'created_on', kind: 'date' },")
  expect(out).toContain('COLUMNS.map(({ field, kind }, index) => ({')
  expect(out).toContain('    [t, locale],')
  expect(out).not.toContain('inferColumns')
})

it('falls back to inferring columns with parenthesized mapping when no spec was on disk', () => {
  const out = buildServicePage('cafm', cafm)
  expect(out).toContain('const COLUMNS: TableColumn[] = []')
  expect(out).toContain('(COLUMNS.length ? COLUMNS : inferColumns(rows)).map(')
  expect(out).toContain('netix service add cafm')
})

it('wires a generated page into lazy exports, routes, and navigation', () => {
  expect(buildLazyPageEntry('cafm')).toBe(
    "export const CafmPage = lazy(() => import('@/pages/cafm'))\n",
  )
  const route = buildRouteEntry('cafm')
  expect(route).toContain('path="/workspace/cafm"')
  expect(route).toContain('<Pages.CafmPage />')
  expect(route).toContain('<LazyRoute>')
  const nav = buildNavEntry('cafm', cafm)
  expect(nav).toContain("label: 'CAFM',")
  expect(nav).toContain("path: '/workspace/cafm',")
  expect(nav).toContain('icon: Boxes,')
})

it("emits source that already satisfies the app's prettier config", async () => {
  const prettier = await import('prettier')
  const config = JSON.parse(
    readFileSync(new URL('../../presets/prettier.json', import.meta.url), 'utf8'),
  ) as Record<string, unknown>

  for (const source of [
    buildServicePage('cafm', cafm),
    buildServicePage('cafm', cafm, [
      { field: 'name', kind: 'text' },
      { field: 'created_on', kind: 'date' },
    ]),
  ]) {
    expect(await prettier.format(source, { ...config, filepath: 'app/pages/cafm.tsx' })).toBe(
      source,
    )
  }
})

it('names the page component after its kebab-case service key', () => {
  const out = buildServicePage('ml-engine', manifest.services['ml-engine']!)
  expect(out).toContain('export default function MlEnginePage()')
})
