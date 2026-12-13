// @vitest-environment node
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { paginatedSpec, tempDir } from '../../tests/helpers/cli'
import { readSchemaColumns, specPathFor } from './openapi'

const dir = tempDir('netix-openapi-')

const spec = (properties: string) => paginatedSpec('/api/thing/', properties)

const write = (body: string) => {
  mkdirSync(join(dir.path, 'schema'), { recursive: true })
  const path = specPathFor(dir.path, 'thing-service')
  writeFileSync(path, body)
  return path
}

it('reads field names and render kinds through the paginated envelope', () => {
  const path = write(
    spec(`        id: { type: integer }
        name: { type: string }
        created_on: { type: string, format: date-time }
        is_active: { type: boolean }
        weight: { type: number }`),
  )
  expect(readSchemaColumns(path, '/api/thing/')).toEqual([
    { field: 'name', kind: 'text' },
    { field: 'id', kind: 'number' },
    { field: 'created_on', kind: 'date' },
    { field: 'is_active', kind: 'boolean' },
    { field: 'weight', kind: 'number' },
  ])
})

it('leads with the fields that identify a record, then keeps spec order', () => {
  const path = write(
    spec(`        id: { type: integer }
        created_on: { type: string, format: date }
        status: { type: string }
        name: { type: string }`),
  )
  expect(readSchemaColumns(path, '/api/thing/').map((c) => c.field)).toEqual([
    'name',
    'status',
    'id',
    'created_on',
  ])
})

it('drops fields with no sensible cell, objects, arrays and untyped blobs', () => {
  const path = write(
    spec(`        name: { type: string }
        payload: { type: object }
        tags: { type: array, items: { type: string } }
        extra: {}
        nested: { $ref: '#/components/schemas/Item' }`),
  )
  expect(readSchemaColumns(path, '/api/thing/')).toEqual([{ field: 'name', kind: 'text' }])
})

it('drops plumbing fields whatever their type', () => {
  const path = write(
    spec(`        name: { type: string }
        is_deleted: { type: boolean }
        organization_id: { type: integer }
        url: { type: string }
        attachment_urls: { type: string }`),
  )
  expect(readSchemaColumns(path, '/api/thing/')).toEqual([{ field: 'name', kind: 'text' }])
})

it('unwraps nullable unions to the type that carries the rendering', () => {
  const path = write(
    spec(`        description: { type: [string, 'null'] }
        scheduled_at: { type: [string, 'null'], format: date-time }
        count: { type: ['null', integer] }`),
  )
  expect(readSchemaColumns(path, '/api/thing/')).toEqual([
    { field: 'description', kind: 'text' },
    { field: 'scheduled_at', kind: 'date' },
    { field: 'count', kind: 'number' },
  ])
})

it('caps the column count so a 48-field record does not render 48 columns', () => {
  const fields = Array.from({ length: 30 }, (_, i) => `        f${i}: { type: string }`).join('\n')
  expect(readSchemaColumns(write(spec(fields)), '/api/thing/')).toHaveLength(7)
})

it('answers empty, never throws, when the spec cannot say', () => {
  expect(readSchemaColumns(join(dir.path, 'schema/missing.yaml'), '/api/thing/')).toEqual([])
  expect(readSchemaColumns(write('\t:\n  - [unbalanced'), '/api/thing/')).toEqual([])
  expect(readSchemaColumns(write('just a string'), '/api/thing/')).toEqual([])
  expect(readSchemaColumns(write(spec('        name: { type: string }')), '/api/other/')).toEqual(
    [],
  )
  // Malformed $ref and detail route with no `results` collection.
  expect(
    readSchemaColumns(
      write(`openapi: 3.1.0
paths:
  /api/thing/:
    get:
      responses:
        '200':
          content:
            application/json:
              schema: { $ref: '#/' }
`),
      '/api/thing/',
    ),
  ).toEqual([])
  expect(
    readSchemaColumns(
      write(`openapi: 3.1.0
paths:
  /api/thing/:
    get:
      responses:
        '200':
          content:
            application/json:
              schema: { type: object, properties: { id: { type: integer } } }
`),
      '/api/thing/',
    ),
  ).toEqual([])
})
