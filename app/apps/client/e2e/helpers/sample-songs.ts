import { buildLibrary } from '@church-hub/song-formats'
import type { BrowserContext } from '@playwright/test'

/**
 * What a phone app's guest and demo read from the internet (it ships no
 * lyrics or Bible text), as the hub and Radio Crestin's Bibles would serve
 * it: the sample songs an admin uploads to the hub's public bucket
 * (served under /cdn), and a Bible from GitHub. Test songs, never real
 * ones. Every answer carries the CORS the app's webview needs.
 */

const SAMPLE_LIBRARY =
  'https://hub.radiocrestin.ro/cdn/libraries/church-hub-samples/'
const BIBLES =
  'https://raw.githubusercontent.com/radio-crestin/Holy-Bible-XML-Format/'
const CORS = { 'Access-Control-Allow-Origin': '*' }

/** The sample songs, by title: the first is the demo's live one. */
export const SAMPLE_SONGS = [
  { title: 'Sample song A', line: 'The first sample line' },
  { title: 'Sample song B', line: 'The second sample line' },
]

const openSong = (title: string, line: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><song><title>${title}</title><lyrics>[V1]\n ${line}</lyrics></song>`

const BIBLE_XML = `<?xml version="1.0" encoding="utf-8"?>
<bible translation="Test"><testament name="Old"><book number="1"><chapter number="1"><verse number="1">A test verse.</verse></chapter></book></testament></bible>`

/** The sample songs uploaded to the hub. */
export async function routeSampleSongs(context: BrowserContext): Promise<void> {
  const { manifest, shards } = await buildLibrary(
    {
      sourceId: 'church-hub-samples',
      name: 'Sample songs',
      categoryName: 'Sample songs',
      listed: true,
      publisher: 'Church Hub',
    },
    SAMPLE_SONGS.map(({ title, line }, index) => ({
      id: `sample-song-${index}`,
      title,
      xml: openSong(title, line),
      lyrics: [line],
    })),
  )
  await context.route(`${SAMPLE_LIBRARY}**`, (route) => {
    const path = route.request().url().slice(SAMPLE_LIBRARY.length)
    if (path === 'manifest.json') {
      return route.fulfill({ json: manifest, headers: CORS })
    }
    const shard = shards.get(path)
    if (!shard) return route.fulfill({ status: 404, headers: CORS })
    return route.fulfill({ body: Buffer.from(shard), headers: CORS })
  })
}

/** No sample songs uploaded yet: the bucket answers 404. */
export async function routeNoSampleSongs(
  context: BrowserContext,
): Promise<void> {
  await context.route(`${SAMPLE_LIBRARY}**`, (route) =>
    route.fulfill({ status: 404, headers: CORS }),
  )
}

/** The hub out of reach: no internet. */
export async function cutSampleSongs(context: BrowserContext): Promise<void> {
  await context.route(`${SAMPLE_LIBRARY}**`, (route) =>
    route.abort('internetdisconnected'),
  )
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
