import { execFile } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { checkSource } from './helpers/song-folder-source'
import { SyncService } from './helpers/sync-service'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'

/**
 * The song sources Church Hub offers every app (CH-177): a library the
 * build publishes with its token (scripts/publish-library.ts), listed as
 * featured (by the build's token here; admins do it in the backend's admin
 * panel), offered by an app that starts, shipped with the installer
 * (scripts/bundle-song-libraries.ts) and imported from that copy with no
 * internet.
 */

const APP_DIR = fileURLToPath(new URL('../../..', import.meta.url))
const PUBLISH_TOKEN = 'e2e-library-publish-token'
const SOURCE_ID = 'e2e-hymns'

const s3 = new FakeS3()
const service = new SyncService()

/**
 * Runs one of the server's scripts as the build does; asynchronously, as
 * the sync service it talks to runs in this test's own process.
 */
function runScript(
  args: string[],
  env: Record<string, string>,
): Promise<{ status: number; output: string }> {
  return new Promise((resolve) => {
    execFile(
      'bun',
      args,
      {
        cwd: join(APP_DIR, 'apps/server'),
        env: { ...process.env, CHURCH_HUB_SYNC_URL: service.url, ...env },
        timeout: 120_000,
      },
      (error, stdout, stderr) =>
        resolve({
          status: error ? Number(error.code ?? 1) || 1 : 0,
          output: `${stdout}${stderr}`,
        }),
    )
  })
}

test.describe
  .serial('Featured song sources', () => {
    test.setTimeout(180_000)
    let folder = ''
    let s3Running = false

    test.beforeAll(async () => {
      folder = makeTempDir('church-hub-e2e-featured-')
      await s3.start()
      s3Running = true
      await service.start(s3.endpoint, {
        LIBRARY_PUBLISH_TOKEN: PUBLISH_TOKEN,
        LIBRARY_RATE_LIMIT_PER_MINUTE: '1000',
      })
    })

    test.beforeEach(({ page }) => setAppLanguage(page, 'en'))

    test.afterAll(async () => {
      await service.dispose()
      if (s3Running) await s3.stop()
      removeTempDir(folder)
    })

    test('the build publishes a library with its token, and only with it', async ({
      request,
    }) => {
      const uniq = Date.now()
      const category = (
        await (
          await request.post('/api/categories', {
            data: { name: `Featured ${uniq}` },
          })
        ).json()
      ).data as { id: number }
      for (const title of [`Hymn A ${uniq}`, `Hymn B ${uniq}`]) {
        await request.post('/api/songs', {
          data: {
            title,
            categoryId: category.id,
            slides: [{ content: `${title} words`, sortOrder: 0 }],
          },
        })
      }
      const file = join(folder, 'hymns.chsongs')
      const exported = await request.get(
        `/api/song-sources/export?categoryId=${category.id}`,
      )
      writeFileSync(file, await exported.body())

      const args = [
        'scripts/publish-library.ts',
        file,
        SOURCE_ID,
        'E2E Hymns',
        'E2E Hymns',
      ]
      const refused = await runScript(args, {
        LIBRARY_PUBLISH_TOKEN: 'wrong-token',
      })
      expect(refused.status).not.toBe(0)
      const published = await runScript(args, {
        LIBRARY_PUBLISH_TOKEN: PUBLISH_TOKEN,
      })
      expect(published.output).toContain('published 2 songs')
      expect(published.status).toBe(0)
      // Nothing changed: nothing is sent again.
      expect(
        (await runScript(args, { LIBRARY_PUBLISH_TOKEN: PUBLISH_TOKEN }))
          .output,
      ).toContain('unchanged')
    })

    test('listed as featured, it is offered by an app that starts', async () => {
      const listed = await fetch(`${service.url}/sync/featured-sources`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${PUBLISH_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sources: [
            {
              sourceId: SOURCE_ID,
              name: 'E2E Hymns',
              categoryName: 'E2E Hymns',
            },
          ],
        }),
      })
      expect(listed.status).toBe(200)

      // An app reads the list when it starts (and twice a day).
      const app = new ExtraServer()
      await app.start({
        CHURCH_HUB_SYNC_URL: service.url,
        CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
        CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
      })
      try {
        const api = await app.adminRequest()
        const offered = async () =>
          (await (await api.get('/api/song-sources')).json()).data as Array<{
            id: string
            format: string
            origin: string
          }>
        await expect
          .poll(async () => (await offered()).find((s) => s.id === SOURCE_ID))
          .toMatchObject({ format: 'song-bundle-folder', origin: 'built-in' })
        // The built-in sources it does not name are still offered.
        expect(
          (await offered()).some((source) => source.id === 'resurse-crestine'),
        ).toBe(true)
        await api.dispose()
      } finally {
        await app.dispose()
      }
    })

    test('the installer ships it, and a PC with no internet imports it', async () => {
      const bundled = join(folder, 'song-libraries')
      const bundle = await runScript(
        ['scripts/bundle-song-libraries.ts', bundled],
        {
          CI: 'true',
        },
      )
      expect(bundle.output).toContain('Bundled E2E Hymns: 2 songs')
      expect(existsSync(join(bundled, 'featured.json'))).toBe(true)
      expect(existsSync(join(bundled, SOURCE_ID, 'manifest.json'))).toBe(true)

      // The bucket goes away: no internet.
      await s3.stop()
      s3Running = false

      const offline = new ExtraServer()
      await offline.start({
        CHURCH_HUB_BUNDLED_LIBRARIES_DIR: bundled,
        CHURCH_HUB_SYNC_URL: 'http://127.0.0.1:9',
        CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
        CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
      })
      try {
        const api = await offline.adminRequest()
        const sources = (await (await api.get('/api/song-sources')).json())
          .data as Array<{ id: string }>
        expect(sources.some((source) => source.id === SOURCE_ID)).toBe(true)
        const check = await checkSource(api, SOURCE_ID)
        expect(check.newCount + check.imported).toBe(2)
        await api.dispose()
      } finally {
        await offline.dispose()
      }
    })
  })
