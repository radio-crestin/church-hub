import { BUILT_IN_SONG_SOURCE_CONFIGS } from './built-in'
import type { SongSource } from './types'
import { HUB_URL } from '../backend/hubUrl'

/** The hub's copy of our `song-sources` release, where the song files are. */
const SONG_SOURCES_RELEASE = `${HUB_URL}/cdn/releases/song-sources`

/**
 * A file of our release, from CHURCH_HUB_SONG_SOURCES_RELEASE_URL instead
 * when it is set: a fork's own release, or the e2e suite's stand-in.
 */
function fromOurRelease(url: string): string {
  const base = process.env.CHURCH_HUB_SONG_SOURCES_RELEASE_URL
  if (!base || !url.startsWith(`${SONG_SOURCES_RELEASE}/`)) return url
  return `${base.replace(/\/+$/, '')}${url.slice(SONG_SOURCES_RELEASE.length)}`
}

/** The song sources shipped with the app (see `built-in/`). */
export const BUILT_IN_SONG_SOURCES: SongSource[] =
  BUILT_IN_SONG_SOURCE_CONFIGS.map((config) => ({
    ...config,
    url: fromOurRelease(config.url),
    origin: 'built-in',
  }))
