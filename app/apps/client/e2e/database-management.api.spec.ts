import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

import { makeTempDir, removeTempDir } from './helpers/temp-dir'

test.describe('Database Management - API', () => {
  test('the database: info, search index rebuilds, export and import', async ({
    request,
  }) => {
    // Two rebuilds of the 26,000 bundled songs' index, then an export: near
    // the default 30 s on a busy machine.
    test.slow()
    await test.step('can get database info', async () => {
      const response = await request.get('/api/database/info')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(json).toHaveProperty('data')
      expect(json.data).toHaveProperty('path')
      expect(json.data).toHaveProperty('sizeBytes')
      expect(typeof json.data.path).toBe('string')
      expect(typeof json.data.sizeBytes).toBe('number')
      expect(json.data.sizeBytes).toBeGreaterThan(0)
    })
    await test.step('database info includes data directory', async () => {
      const response = await request.get('/api/database/info')
      const json = await response.json()

      expect(json.data).toHaveProperty('dataDir')
      expect(typeof json.data.dataDir).toBe('string')
      expect(json.data.dataDir.length).toBeGreaterThan(0)
    })
    await test.step('can rebuild search indexes', async () => {
      const response = await request.post(
        '/api/database/rebuild-search-indexes',
      )
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(json.data).toHaveProperty('success')
      expect(json.data.success).toBe(true)
      expect(json.data).toHaveProperty('duration')
      expect(typeof json.data.duration).toBe('number')
    })
    await test.step('can rebuild specific search indexes (songs only)', async () => {
      const response = await request.post(
        '/api/database/rebuild-search-indexes',
        {
          data: { songs: true },
        },
      )
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(json.data.success).toBe(true)
    })
    await test.step('can rebuild specific search indexes (bible only)', async () => {
      const response = await request.post(
        '/api/database/rebuild-search-indexes',
        {
          data: { bible: true },
        },
      )
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(json.data.success).toBe(true)
    })
    await test.step('can rebuild specific search indexes (schedules only)', async () => {
      const response = await request.post(
        '/api/database/rebuild-search-indexes',
        {
          data: { schedules: true },
        },
      )
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(json.data.success).toBe(true)
    })
    await test.step('database export requires destination path', async () => {
      const response = await request.post('/api/database/export', {
        data: {},
      })
      expect(response.status()).toBe(400)
    })
    await test.step('database import requires source path', async () => {
      const response = await request.post('/api/database/import', {
        data: {},
      })
      expect(response.status()).toBe(400)
    })
    await test.step('database import with non-existent file returns error', async () => {
      const response = await request.post('/api/database/import', {
        data: {
          sourcePath: join(tmpdir(), 'nonexistent-db-file-12345.sqlite'),
        },
      })
      expect([400, 500]).toContain(response.status())
    })
    await test.step('can export database to temp path', async () => {
      const folder = makeTempDir('church-hub-e2e-export-')
      const exportPath = join(folder, 'export.sqlite')

      try {
        const response = await request.post('/api/database/export', {
          data: { destinationPath: exportPath },
        })

        expect(response.status()).toBe(200)
        const json = await response.json()
        expect(json.data).toHaveProperty('success')
        expect(json.data.success).toBe(true)
        expect(json.data).toHaveProperty('exportedPath')
      } finally {
        removeTempDir(folder)
      }
    })
  })
})
