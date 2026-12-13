import { buildLibrary } from '@church-hub/song-formats'
import type { BrowserContext } from '@playwright/test'

/**
 * What a phone app's demo reads from the internet (it ships no lyrics or
 * Bible text), as the hub and Radio Crestin's Bibles would serve it: the
 * backend names Church Hub's library, the bucket (/cdn) serves its
 * manifest and shards, GitHub the Bible. Every answer carries the CORS the
 * app's webview needs.
 */

const HUB_API = 'https://hub.radiocrestin.ro/api'
const LIBRARY = 'https://hub.radiocrestin.ro/cdn/libraries/church-hub/'
const BIBLES =
  'https://raw.githubusercontent.com/radio-crestin/Holy-Bible-XML-Format/'
const CORS = { 'Access-Control-Allow-Origin': '*' }

/** The demo's songs (features/demo seedDemo), the first with the landing page's first line. */
export const DEMO_LIBRARY_SONGS = [
  {
    title: 'Cât de mare eşti Isus',
    line: 'Cât de mare eşti Isus, cât eşti Tu de frumos!',
  },
  { title: 'Lauda pe Domnul o suflete', line: 'Laudă pe Domnul, o suflete!' },
  { title: 'Doamne sfinte Te marim', line: 'Doamne sfinte, Te mărim!' },
  { title: 'Mare e Domnul', line: 'Mare e Domnul și vrednic de laudă!' },
]

const DEMO_BIBLE_VERSE = 'La început, Dumnezeu a făcut cerurile și pământul.'

const openSong = (title: string, line: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><song><title>${title}</title><lyrics>[V1]\n ${line}</lyrics></song>`

const BIBLE_XML = `<?xml version="1.0" encoding="utf-8"?>
<bible translation="Demo"><testament name="Old"><book number="1"><chapter number="1"><verse number="1">${DEMO_BIBLE_VERSE}</verse></chapter></book></testament></bible>`

/** Church Hub's library on the hub, holding the demo's songs. */
export async function routeHubLibrary(context: BrowserContext): Promise<void> {
  const { manifest, shards } = await buildLibrary(
    {
      sourceId: 'church-hub',
      name: 'Church Hub',
      categoryName: 'Church Hub',
      listed: true,
      publisher: 'Church Hub',
    },
    DEMO_LIBRARY_SONGS.map(({ title, line }, index) => ({
      id: `demo-song-${index}`,
      title,
      xml: openSong(title, line),
      lyrics: [line],
    })),
  )
  await context.route(`${HUB_API}/sync/libraries/church-hub`, (route) =>
    route.fulfill({
      json: { manifestUrl: `${LIBRARY}manifest.json` },
      headers: CORS,
    }),
  )
  await context.route(`${LIBRARY}**`, (route) => {
    const path = route.request().url().slice(LIBRARY.length)
    if (path === 'manifest.json') {
      return route.fulfill({ json: manifest, headers: CORS })
    }
    const shard = shards.get(path)
    if (!shard) return route.fulfill({ status: 404, headers: CORS })
    return route.fulfill({ body: Buffer.from(shard), headers: CORS })
  })
}

/** Radio Crestin's Bibles on GitHub: a one-verse Bible. */
export async function routeRadioCrestinBibles(
  context: BrowserContext,
): Promise<void> {
  await context.route(`${BIBLES}**`, (route) =>
    route.fulfill({
      body: BIBLE_XML,
      contentType: 'text/plain',
      headers: CORS,
    }),
  )
}

/** The hub's library out of reach: no internet. */
export async function cutHubLibrary(context: BrowserContext): Promise<void> {
  await context.route(`${HUB_API}/sync/libraries/**`, (route) =>
    route.abort('internetdisconnected'),
  )
}
