// @vitest-environment node
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { tempDir } from '../../tests/helpers/cli'
import { loadManifest } from './services'

const VALID_SERVICE = {
  backendRepo: 'a/b',
  specPath: 'openapi/x.yaml',
  envVar: 'VITE_X_BASE_URL',
  apiSubdomain: 'x.api',
  listEndpoint: '/api/x/',
  localPort: 1,
}

it('loads and validates the committed manifest', () => {
  const manifest = loadManifest()
  const keys = Object.keys(manifest.services)
  // The always-wired user service leads; the rest are alphabetical.
  expect(keys[0]).toBe('user')
  expect(keys.length).toBeGreaterThan(1)
  expect(keys.slice(1)).toEqual([...keys.slice(1)].sort())

  for (const service of Object.values(manifest.services)) {
    expect(service.backendRepo).toMatch(/^NETIX-AI\/[\w-]+$/)
    expect(service.specPath).toMatch(/^openapi\/[\w-]+\.yaml$/)
    expect(service.envVar).toMatch(/^VITE_[A-Z_]+_BASE_URL$/)
    expect(service.localPort).toBeGreaterThan(0)
    // Curated per service from its own OpenAPI spec, a collection, not a detail route.
    expect(service.listEndpoint).toMatch(/^\/[\w/-]+\/$/)
  }
})

describe('rejects invalid manifests', () => {
  const dir = tempDir('netix-manifest-')

  it.each<[string, Record<string, unknown>, string]>([
    ['missing field', { backendRepo: undefined }, 'x is missing backendRepo'],
    ['relative listEndpoint', { listEndpoint: 'api/x/' }, 'x listEndpoint must start with "/"'],
    ['non-numeric port', { localPort: 'many' }, 'x has no localPort'],
  ])('rejects %s', (_label, overrides, expectedError) => {
    const file = join(dir.path, 'services.json')
    writeFileSync(file, JSON.stringify({ services: { x: { ...VALID_SERVICE, ...overrides } } }))
    expect(() => loadManifest(pathToFileURL(file))).toThrow(expectedError)
  })
})
