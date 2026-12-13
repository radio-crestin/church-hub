import type { BrowserContext } from '@playwright/test'

import { publishedDemoSongs } from '../../demoSongsBuild'
import { DEMO_KEYS, DEMO_SONGS } from '../../src/features/demo/demoSongs'

/**
 * The demo's songs on the hub, as the public web app publishes them
 * (demoSongsBuild.ts): the phone app's demo seeds them from there.
 */
const HUB_DEMO_SONGS_DIR = 'https://hub.radiocrestin.ro/assets/demo-songs/'
const { fileName, source } = publishedDemoSongs()

/** The address the phone build links them at: the public build's file. */
export const HUB_DEMO_SONGS = `https://hub.radiocrestin.ro/${fileName}`

/** The landing page's songs, each with the key the demo sets, the first live. */
export const LANDING_SONGS = DEMO_SONGS.map((title, i) => ({
  title,
  keyLine: DEMO_KEYS[i],
}))

const CORS = { 'Access-Control-Allow-Origin': '*' }

/**
 * The hub's copy of the demo's songs, with the CORS nginx gives it; any
 * other name under its folder answers 404, as one the hub doesn't have.
 * `missing`: gone from the hub. Returns the addresses asked for.
 */
export async function routeHubDemoSongs(
  context: BrowserContext,
  { missing = false }: { missing?: boolean } = {},
): Promise<string[]> {
  const asked: string[] = []
  await context.route(`${HUB_DEMO_SONGS_DIR}**`, (route) => {
    const url = route.request().url()
    asked.push(url)
    if (missing || url !== HUB_DEMO_SONGS) {
      return route.fulfill({ status: 404, headers: CORS })
    }
    return route.fulfill({
      body: source,
      contentType: 'application/json',
      headers: CORS,
    })
  })
  return asked
}
