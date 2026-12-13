import { buildLibrary } from '@church-hub/song-formats'
import type { BrowserContext } from '@playwright/test'

/**
 * What the phone app reads from the internet (it ships no lyrics or Bible
 * text), as the hub and Radio Crestin's Bibles would serve it: Church
 * Hub's public library, which an admin uploads to the hub's public bucket
 * (served under /cdn), and a Bible from GitHub. Test songs and verses,
 * never real ones. Every answer carries the CORS the app's webview needs.
 */

const PUBLIC_LIBRARY =
  'https://hub.radiocrestin.ro/cdn/libraries/church-hub-public/'
const BIBLES =
  'https://raw.githubusercontent.com/radio-crestin/Holy-Bible-XML-Format/'
const CORS = { 'Access-Control-Allow-Origin': '*' }

/** The public library's songs, by title: the first is the demo's live one. */
export const PUBLIC_SONGS = [
  { title: 'Evening hymn', line: 'The evening’s test line' },
  { title: 'Morning song', line: 'The morning’s test line' },
]

/** The test Bible's verses: Genesis 1 and 2, then Exodus 1. */
export const BIBLE_VERSES = {
  genesis1: 'The first test verse.',
  genesis2: 'The second chapter’s verse.',
  exodus1: 'The second book’s verse.',
}

const openSong = (title: string, line: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><song><title>${title}</title><lyrics>[V1]\n ${line}</lyrics></song>`

/** A song whose file isn't OpenSong: the demo skips it. Sorted first. */
export const BROKEN_SONG = 'Broken song'

/** A Bible file with no book in it: nothing to read. */
export const EMPTY_BIBLE_XML =
  '<?xml version="1.0" encoding="utf-8"?><bible translation="Empty"></bible>'

const BIBLE_XML = `<?xml version="1.0" encoding="utf-8"?>
<bible translation="Test"><testament name="Old">
<book number="1"><chapter number="1"><verse number="1">${BIBLE_VERSES.genesis1}</verse></chapter><chapter number="2"><verse number="1">${BIBLE_VERSES.genesis2}</verse></chapter></book>
<book number="2"><chapter number="1"><verse number="1">${BIBLE_VERSES.exodus1}</verse></chapter></book>
</testament></bible>`

/** John 3:16 in Cornilescu 1928, as Radio Crestin's file writes it: with the cedilla ş ţ. */
const JOHN_3_16_CEDILLA =
  'Fiindcă atît de mult a iubit Dumnezeu lumea, că a dat pe singurul Lui Fiu, pentruca oricine crede în El, să nu piară, ci să aibă viaţa veşnică.'

/** That verse as the app shows it: with ș ț (comma below). */
export const JOHN_3_16 = JOHN_3_16_CEDILLA.replace(
  'viaţa veşnică',
  'viața veșnică',
)

/** A Romanian Bible file as Radio Crestin's: no book names, cedilla letters. */
export const ROMANIAN_BIBLE_XML = `<?xml version="1.0" encoding="utf-8"?>
<bible translation="Romanian Cornilescu 1928"><testament name="New">
<book number="43"><chapter number="3"><verse number="16">${JOHN_3_16_CEDILLA}</verse></chapter></book>
</testament></bible>`

/** Church Hub's public library on the hub, holding PUBLIC_SONGS (and BROKEN_SONG, when asked). */
export async function routePublicLibrary(
  context: BrowserContext,
  { withBrokenSong = false }: { withBrokenSong?: boolean } = {},
): Promise<void> {
  const { manifest, shards } = await buildLibrary(
    {
      sourceId: 'church-hub-public',
      name: 'Church Hub',
      categoryName: 'Church Hub',
      listed: true,
      publisher: 'Church Hub',
    },
    [
      ...PUBLIC_SONGS.map(({ title, line }, index) => ({
        id: `public-song-${index}`,
        title,
        xml: openSong(title, line),
        lyrics: [line],
      })),
      ...(withBrokenSong
        ? [{ id: 'broken', title: BROKEN_SONG, xml: 'not a song', lyrics: [] }]
        : []),
    ],
  )
  await context.route(`${PUBLIC_LIBRARY}**`, (route) => {
    const path = route.request().url().slice(PUBLIC_LIBRARY.length)
    if (path === 'manifest.json') {
      return route.fulfill({ json: manifest, headers: CORS })
    }
    const shard = shards.get(path)
    if (!shard) return route.fulfill({ status: 404, headers: CORS })
    return route.fulfill({ body: Buffer.from(shard), headers: CORS })
  })
}

/** Nothing uploaded yet: the bucket answers 404. */
export async function routeEmptyPublicLibrary(
  context: BrowserContext,
): Promise<void> {
  await context.route(`${PUBLIC_LIBRARY}**`, (route) =>
    route.fulfill({ status: 404, headers: CORS }),
  )
}

/** Something at the library's address that isn't a library manifest. */
export async function routeMalformedPublicLibrary(
  context: BrowserContext,
): Promise<void> {
  await context.route(`${PUBLIC_LIBRARY}**`, (route) =>
    route.fulfill({ json: { songs: 'none' }, headers: CORS }),
  )
}

/** The hub out of reach: no internet. */
export async function cutPublicLibrary(context: BrowserContext): Promise<void> {
  await context.route(`${PUBLIC_LIBRARY}**`, (route) =>
    route.abort('internetdisconnected'),
  )
}

/** Radio Crestin's Bibles on GitHub: the test Bible, or the file given. */
export async function routeRadioCrestinBibles(
  context: BrowserContext,
  xml = BIBLE_XML,
): Promise<void> {
  await context.route(`${BIBLES}**`, (route) =>
    route.fulfill({
      body: xml,
      contentType: 'text/plain',
      headers: CORS,
    }),
  )
}
