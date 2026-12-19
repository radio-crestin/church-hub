import { expect, test } from '@playwright/test'

import { FakeS3 } from './helpers/fake-s3'

/**
 * A shared song-source link is fetched by this machine, so it must never
 * reach the machine itself or the church's private network: not directly,
 * and not through a redirect. (The suite allows 127.0.0.1 only, for its
 * stand-in S3; every other private range stays refused.)
 */
test.describe('Song source links stay off private networks', () => {
  const s3 = new FakeS3()

  test.beforeAll(async () => {
    await s3.start()
  })
  test.afterAll(async () => {
    await s3.stop()
  })

  test('a link to a private network, by address or redirect, or over plain http, is refused', async ({
    request,
  }) => {
    const add = async (url: string) => {
      const res = await request.post('/api/song-sources', { data: { url } })
      return { status: res.status(), error: (await res.json()).error as string }
    }
    for (const url of [
      'https://169.254.169.254/latest/meta-data/',
      'https://10.0.0.1/manifest.json',
      'https://172.16.5.4/manifest.json',
      'https://192.168.1.1/manifest.json',
      'https://0.0.0.0/manifest.json',
      'https://[fd00::1]/manifest.json',
      'https://[fe80::1]/manifest.json',
      'https://[::ffff:10.0.0.1]/manifest.json',
    ]) {
      const refused = await add(url)
      expect(refused.status, url).toBe(400)
      expect(refused.error, url).toContain('private network')
    }

    const plainHttp = await add('http://example.com/manifest.json')
    expect(plainHttp.status).toBe(400)
    expect(plainHttp.error).toContain('https')

    s3.redirects.set('/church/moved.json', 'https://10.1.2.3/manifest.json')
    const redirected = await add(`${s3.endpoint}/church/moved.json`)
    expect(redirected.status).toBe(400)
    expect(redirected.error).toContain('private network')
  })
})
