import { expect, test } from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'

/**
 * The hub serves the files that let iOS and Android open its links in the
 * app (docs/app-links.md), as JSON. The store-app banner's functions:
 * app-banner.api.spec.ts.
 */

const publicApp = new PublicAppServer()

const UPLOAD_KEY =
  'AB:57:5B:CD:94:42:A9:1C:D0:4C:60:0C:F2:A8:87:E4:6B:25:76:51:2C:5A:16:04:52:AE:10:35:73:5C:0A:58'
const PLAY_SIGNING_KEY =
  '1E:84:82:FE:23:50:D9:4D:94:10:4F:01:72:1A:95:A7:5F:65:3D:90:59:99:E7:50:ED:EE:1F:0B:EF:C8:2E:71'

test.describe
  .serial('Open in the app', () => {
    test.beforeAll(async () => {
      // The public app's build takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
    })

    test('the hub serves the files iOS and Android verify its links with, as JSON', async ({
      request,
    }) => {
      const association = await request.get(
        `${publicApp.url}/.well-known/apple-app-site-association`,
        { maxRedirects: 0 },
      )
      expect(association.status()).toBe(200)
      expect(association.headers()['content-type']).toBe('application/json')
      const [details] = (await association.json()).applinks.details
      expect(details.appIDs).toEqual(['CKFK7S3569.ro.radiocrestin.churchhub'])
      const excluded = details.components
        .filter((component: { exclude?: boolean }) => component.exclude)
        .map((component: { '/': string }) => component['/'])
      expect(excluded).toEqual(
        expect.arrayContaining([
          '/',
          '/en',
          '/en/*',
          '/landing/*',
          '/api/*',
          '/cdn/*',
          '/demo',
          '/demo/*',
          '/login',
          '/login/*',
          '/*/s/*',
          '/admin',
        ]),
      )
      // Invites open the app, which joins with them.
      expect(excluded).not.toContain('/join')
      expect(excluded).not.toContain('/*/join')
      // Every other path, read last: the web app's pages.
      expect(details.components.at(-1)).toEqual({ '/': '*' })

      const assetLinks = await request.get(
        `${publicApp.url}/.well-known/assetlinks.json`,
        { maxRedirects: 0 },
      )
      expect(assetLinks.status()).toBe(200)
      expect(assetLinks.headers()['content-type']).toBe('application/json')
      expect(await assetLinks.json()).toEqual([
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: 'ro.radiocrestin.churchhub',
            sha256_cert_fingerprints: [PLAY_SIGNING_KEY, UPLOAD_KEY],
          },
        },
      ])

      // The service worker never answers them with the app's page.
      const worker = await (await request.get(`${publicApp.url}/sw.js`)).text()
      expect(worker).toContain(String.raw`/^\/\.well-known\//`)
    })
  })
