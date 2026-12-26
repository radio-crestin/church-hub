import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import {
  publishResurseCrestine,
  resurseCrestineFile,
} from './helpers/resurse-crestine-release'
import { checkSource } from './helpers/song-folder-source'

/**
 * Resurse Creștine, like every built-in song file, is read from the
 * `song-sources` files on the hub (docs/managed-song-sources.md), stood in for
 * by an S3 stand-in at /song-sources. The server refuses a file that is
 * damaged (a ZIP entry's CRC-32 differs) or whose manifest's checksum is not
 * the `.sha256` published next to it.
 */

const SOURCE = 'resurse-crestine'
const ts = Date.now()

let s3: FakeS3
let server: ExtraServer
let api: APIRequestContext

test.setTimeout(300_000)

test.beforeAll(async () => {
  test.setTimeout(300_000)
  s3 = new FakeS3()
  await s3.start()
  server = new ExtraServer()
  await server.start({
    CHURCH_HUB_SONG_SOURCES_RELEASE_URL: `${s3.endpoint}/song-sources`,
    CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
    CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
  })
  api = await server.adminRequest()
})

test.afterAll(async () => {
  await api?.dispose()
  await server?.dispose()
  await s3?.stop()
})

test('Resurse Creștine is read from the release, never a damaged file or one off its checksum', async () => {
  await test.step('the app reads Resurse Creștine from the release', async () => {
    const archive = await resurseCrestineFile(`good-${ts}`, [
      'first line',
      'second line',
    ])
    publishResurseCrestine(s3, archive, `good-${ts}`)

    const checksum = await api.get(`/api/song-sources/${SOURCE}/checksum`)
    expect((await checksum.json()).data.checksum).toBe(`good-${ts}`)

    const download = await api.get(`/api/song-sources/${SOURCE}/archive`)
    expect(download.ok()).toBe(true)
    expect(Buffer.from(await download.body())).toEqual(archive)

    const check = await checkSource(api, SOURCE)
    expect(check.newCount + check.imported).toBe(2)

    // The bucket's endpoint is gone with the bucket: a 404, not the client page.
    const managed = await api.get(`/api/song-sources/${SOURCE}/managed`)
    expect(managed.status()).toBe(404)
    expect(managed.headers()['content-type']).toContain('application/json')
  })

  await test.step('a song file whose checksum is not the published one is refused', async () => {
    // The upload caught half-way: the new .sha256, the old file.
    publishResurseCrestine(
      s3,
      await resurseCrestineFile(`old-${ts}`, ['old line']),
      `new-${ts}`,
    )

    const download = await api.get(`/api/song-sources/${SOURCE}/archive`)
    expect(download.status()).toBe(502)
    expect((await download.json()).error).toContain(
      'does not match its checksum',
    )

    const check = (await checkSource(api, SOURCE)) as { error?: string }
    expect(check.error).toContain('does not match its checksum')
  })

  await test.step('a damaged song file is refused', async () => {
    const line = `a line to damage ${ts}`
    const archive = await resurseCrestineFile(`damaged-${ts}`, [line])
    // JSZip stores entries uncompressed by default: flip a byte of the lyrics.
    const at = archive.indexOf(line)
    expect(at).toBeGreaterThan(0)
    archive[at] = (archive[at] as number) ^ 0x01
    publishResurseCrestine(s3, archive, `damaged-${ts}`)

    const download = await api.get(`/api/song-sources/${SOURCE}/archive`)
    expect(download.status()).toBe(502)
    expect((await download.json()).error).toContain('CRC32')
  })
})
