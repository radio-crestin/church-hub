import type { BrowserContext } from '@playwright/test'

/**
 * The Bible the phone app's demo reads from the internet (the app ships no
 * Bible text), as Radio Crestin's Bibles on GitHub would serve it: test
 * verses, never real ones, but for John 3:16 in Romanian. Every answer
 * carries the CORS the app's webview needs.
 */

const BIBLES =
  'https://raw.githubusercontent.com/radio-crestin/Holy-Bible-XML-Format/'
const CORS = { 'Access-Control-Allow-Origin': '*' }

const BIBLE_XML = `<?xml version="1.0" encoding="utf-8"?>
<bible translation="Test"><testament name="Old">
<book number="1"><chapter number="1"><verse number="1">The first test verse.</verse></chapter></book>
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
