// @vitest-environment node
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { paginatedSpec, tempDir } from '../../tests/helpers/cli'
import { applyScaffoldTransforms, applyServiceWiring } from './scaffold'
import { loadManifest } from './services'
import type { ScaffoldOptions } from './transforms'

const manifest = loadManifest()

const options = (over: Partial<ScaffoldOptions> = {}) => ({
  name: 'ops-console-ui',
  title: 'Ops Console',
  baseDomain: 'acme.dev',
  devPort: 5173,
  services: ['data', 'cafm'],
  manifest,
  libRef: 'v2.0.0',
  registryUrl: 'https://example.com/r/{name}.json',
  ...over,
})

const dir = tempDir('netix-scaffold-', { copyFixture: true })
const read = (path: string) => dir.read(path)

const cafmSpec = paginatedSpec(
  '/api/service-request/',
  `        id: { type: integer }
        description: { type: [string, 'null'] }
        created_on: { type: string, format: date-time }
        asset_details: { type: object }`,
)

it('applies the full pipeline for data + cafm', () => {
  const notes = applyScaffoldTransforms(dir.path, options())

  expect(JSON.parse(read('package.json')).name).toBe('ops-console-ui')
  expect(read('index.html')).toContain('<title>Ops Console</title>')
  expect(existsSync(join(dir.path, 'ops-console-ui-deployment.yaml'))).toBe(true)
  expect(existsSync(join(dir.path, 'app-ui-deployment.yaml'))).toBe(false)
  expect(read('ops-console-ui-ingress-httproute.yaml')).toContain('    - ops-console-ui.acme.dev\n')
  expect(existsSync(join(dir.path, 'app-ui-ingress-httproute.yaml'))).toBe(false)
  expect(read('.env')).toContain('VITE_BASE_DOMAIN=acme.dev')
  expect(read('.env')).not.toContain('_SERVICE_BASE_URL')
  expect(read('app/client/http-cafm-service-client.ts')).toContain('httpCafmServiceClient')
  expect(read('app/client/http-cafm-service-client.ts')).toContain('ENV.api.cafmService')
  expect(existsSync(join(dir.path, 'app/client/http-cafm-service-client.test.ts'))).toBe(true)
  expect(read('app/client/http-data-service-client.ts')).toContain('ENV.api.dataService')
  expect(read('app/config/env.ts')).toContain("cafmService: serviceUrl('cafm.api', '/cafm-api')")
  expect(read('vite.config.ts')).toContain("'/cafm-api': `https://cafm.api.${baseDomain}`")
  expect(read('vite.config.ts')).toContain('port: 5173,')
  expect(read('docker-compose.yaml')).toContain('- 5173:5173')
  expect(read('orval.config.ts')).toContain("'cafm-service': {")
  expect(JSON.parse(read('components.json')).registries['@netix']).toBe(
    'https://example.com/r/{name}.json',
  )
  expect(notes).toContain('wired cafm-service client')
  expect(notes).toContain('added cafm page (no spec yet, columns inferred from the first row)')
  expect(read('app/pages/cafm.tsx')).toContain('export default function CafmPage()')
  expect(read('app/pages/lazy.ts')).toContain(
    "export const DataPage = lazy(() => import('@/pages/data'))",
  )
  expect(read('app/main.tsx')).toContain('<Pages.DataPage />')
  expect(read('app/lib/navigation.ts')).toContain("path: '/workspace/data',")
  expect(notes).toContain('wrote .env')
})

it('builds the generated page columns from a spec already on disk', () => {
  mkdirSync(join(dir.path, 'schema'), { recursive: true })
  writeFileSync(join(dir.path, 'schema/cafm-service.yaml'), cafmSpec)

  const notes = applyScaffoldTransforms(dir.path, options({ services: ['cafm'] }))

  expect(notes).toContain('added cafm page (3 columns from schema/cafm-service.yaml)')
  const page = read('app/pages/cafm.tsx')
  expect(page).toContain("{ field: 'description', kind: 'text' },")
  expect(page).toContain("{ field: 'id', kind: 'number' },")
  expect(page).toContain("{ field: 'created_on', kind: 'date' },")
  expect(page).not.toContain('asset_details')
  expect(page).not.toContain('inferColumns')
})

it('writes only the selected service and never a data-service leftover', () => {
  applyScaffoldTransforms(dir.path, options({ services: ['user'] }))

  expect(existsSync(join(dir.path, 'app/client/http-data-service-client.ts'))).toBe(false)
  expect(read('app/client/http-user-service-client.ts')).toContain("clientName: 'user-service'")
  expect(read('app/client/http-user-service-client.test.ts')).toContain('user-service')
  expect(read('orval.config.ts')).not.toContain('data-service')
  expect(read('app/config/env.ts')).not.toContain('dataService')
  expect(read('app/config/env.ts')).toContain("userService: serviceUrl('user.api', '/user-api')")
  expect(read('vite.config.ts')).not.toContain('/data-api')
  expect(read('vite.config.ts').match(/'\/user-api'/g)).toHaveLength(1)

  expect(existsSync(join(dir.path, 'app/pages/user.tsx'))).toBe(false)
  expect(read('app/pages/lazy.ts')).not.toContain('UserPage')
  expect(read('app/lib/navigation.ts')).not.toContain("path: '/workspace/user',")
})

it('leaves a service-free app with no clients and an empty api map', () => {
  applyScaffoldTransforms(dir.path, options({ services: [] }))

  expect(read('app/config/env.ts')).toContain('api: {},')
  expect(read('orval.config.ts')).toContain('defineConfig({})')
  expect(read('vite.config.ts').match(/'\/[a-z-]+-api':/g)).toEqual(["'/user-api':"])
})

it('notes files the template no longer carries instead of failing', () => {
  rmSync(join(dir.path, 'app/lib/organization-locale.ts'))
  rmSync(join(dir.path, '.env'))
  const notes = applyScaffoldTransforms(dir.path, options())
  expect(notes).toContain('skipped app/lib/organization-locale.ts (not in template)')
  expect(notes).not.toContain('wrote .env')
})

it('tolerates a template missing the renameable manifests', () => {
  rmSync(join(dir.path, 'app-ui-ingress-httproute.yaml'))
  applyScaffoldTransforms(dir.path, options({ services: ['user'] }))

  expect(existsSync(join(dir.path, 'app/client/http-user-service-client.ts'))).toBe(true)
  expect(existsSync(join(dir.path, 'app/client/http-user-service-client.test.ts'))).toBe(true)
  expect(existsSync(join(dir.path, 'ops-console-ui-ingress-httproute.yaml'))).toBe(false)
  expect(existsSync(join(dir.path, 'ops-console-ui-deployment.yaml'))).toBe(true)
})

it('says nothing about the retired Ingress when the template no longer ships it', () => {
  const notes = applyScaffoldTransforms(dir.path, options())

  expect(notes.filter((note) => note.includes('app-ui-ingress.yaml'))).toEqual([])
  expect(existsSync(join(dir.path, 'ops-console-ui-ingress.yaml'))).toBe(false)
})

it('rewrites and renames the retired Ingress an older template ref still ships', () => {
  writeFileSync(
    join(dir.path, 'app-ui-ingress.yaml'),
    'kind: Ingress\nmetadata:\n  name: app-ui\nspec:\n  rules:\n    - host: app.netixai.dev\n',
  )
  applyScaffoldTransforms(dir.path, options())

  expect(existsSync(join(dir.path, 'app-ui-ingress.yaml'))).toBe(false)
  const ingress = read('ops-console-ui-ingress.yaml')
  expect(ingress).toContain('  name: ops-console-ui\n')
  expect(ingress).toContain('    - host: ops-console-ui.acme.dev\n')
})

describe('applyServiceWiring (netix service add)', () => {
  it('wires a second service into an app scaffolded with one, using schema columns when present', () => {
    applyScaffoldTransforms(dir.path, options({ services: ['data'] }))
    mkdirSync(join(dir.path, 'schema'), { recursive: true })
    writeFileSync(join(dir.path, 'schema/cafm-service.yaml'), cafmSpec)

    const notes = applyServiceWiring(dir.path, ['cafm'], manifest)

    expect(read('app/client/http-cafm-service-client.ts')).toContain('httpCafmServiceClient')
    expect(existsSync(join(dir.path, 'app/client/http-cafm-service-client.test.ts'))).toBe(true)
    expect(read('orval.config.ts')).toContain("'data-service': {")
    expect(read('orval.config.ts')).toContain("'cafm-service': {")
    expect(read('app/config/env.ts')).toContain("cafmService: serviceUrl('cafm.api', '/cafm-api')")
    expect(read('vite.config.ts')).toContain("'/cafm-api': `https://cafm.api.${baseDomain}`")
    expect(read('app/pages/cafm.tsx')).toContain('export default function CafmPage()')
    expect(read('app/pages/cafm.tsx')).toContain("{ field: 'description', kind: 'text' },")
    expect(read('app/pages/lazy.ts')).toContain("import('@/pages/cafm')")
    expect(read('app/main.tsx')).toContain('<Pages.CafmPage />')
    expect(read('app/lib/navigation.ts')).toContain("label: 'CAFM',")
    expect(notes).toContain('wired cafm-service client')
    expect(notes).toContain('added cafm page (3 columns from schema/cafm-service.yaml)')
  })

  it('keeps every app-owned file and entry on a re-run', () => {
    applyScaffoldTransforms(dir.path, options({ services: ['data'] }))
    const customized = `// customized by the app\n${read('app/client/http-data-service-client.ts')}`
    writeFileSync(join(dir.path, 'app/client/http-data-service-client.ts'), customized)

    const notes = applyServiceWiring(dir.path, ['data'], manifest)

    expect(read('app/client/http-data-service-client.ts')).toBe(customized)
    expect(notes).toContain('kept app/client/http-data-service-client.ts (already exists)')
    expect(read('orval.config.ts').match(/'data-service':/g)).toHaveLength(1)
    expect(read('app/config/env.ts').match(/dataService: serviceUrl/g)).toHaveLength(1)
    expect(read('vite.config.ts').match(/'\/data-api':/g)).toHaveLength(1)
    expect(read('app/pages/lazy.ts').match(/DataPage/g)).toHaveLength(1)
    expect(read('app/main.tsx').match(/<Pages\.DataPage \/>/g)).toHaveLength(1)
    expect(read('app/lib/navigation.ts').match(/'\/workspace\/data'/g)).toHaveLength(1)
  })

  it('wires the user service as a client only, never as a page', () => {
    applyServiceWiring(dir.path, ['user'], manifest)

    expect(existsSync(join(dir.path, 'app/client/http-user-service-client.ts'))).toBe(true)
    expect(read('orval.config.ts')).toContain("'user-service': {")
    expect(existsSync(join(dir.path, 'app/pages/user.tsx'))).toBe(false)
    expect(read('app/pages/lazy.ts')).not.toContain('UserPage')
    expect(read('app/lib/navigation.ts')).not.toContain("path: '/workspace/user',")
  })

  it('throws for an unknown service and for a missing anchor file', () => {
    expect(() => applyServiceWiring(dir.path, ['nope'], manifest)).toThrow('unknown service: nope')
    rmSync(join(dir.path, 'orval.config.ts'))
    expect(() => applyServiceWiring(dir.path, ['data'], manifest)).toThrow(
      'orval.config.ts not found',
    )
  })
})

it('keeps the chosen dev port out of the template default', () => {
  applyScaffoldTransforms(dir.path, options({ devPort: 4000 }))

  expect(read('vite.config.ts')).toContain('port: 4000,')
  expect(read('vite.config.ts')).not.toContain('5174')
  expect(read('docker-compose.yaml')).toContain('- 4000:4000')
})
