import type { BrowserContext } from '@playwright/test'

/**
 * The Bible the phone app's demo reads from the internet (the app ships no
 * Bible text), as Radio Crestin's Bibles on GitHub would serve it: test
 * verses, never real ones. Every answer carries the CORS the app's webview
 * needs.
 */

const BIBLES =
  'https://raw.githubusercontent.com/radio-crestin/Holy-Bible-XML-Format/'
const CORS = { 'Access-Control-Allow-Origin': '*' }

const BIBLE_XML = `<?xml version="1.0" encoding="utf-8"?>
<bible translation="Test"><testament name="Old">
<book number="1"><chapter number="1"><verse number="1">The first test verse.</verse></chapter></book>
</testament></bible>`

/** Radio Crestin's Bibles on GitHub, each answered with the test Bible. */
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
