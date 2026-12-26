import { BUILT_IN_SONG_SOURCES } from './builtInSongSources'
import { getFeaturedList, toFeaturedSongSources } from './featured'
import { listLinkSources } from './links/listLinkSources'
import type { SongSource } from './types'

/**
 * Every song source the app can import from: the built-in ones, Resurse
 * Creștine first (each read from the featured list's copy when it names it),
 * the others that list offers (it comes from the cloud or the installer),
 * then added links. A source another one replaces is left out.
 */
export function listSongSources(): SongSource[] {
  const list = getFeaturedList()
  const featured = new Map(
    (list ? toFeaturedSongSources(list) : []).map((s) => [s.id, s]),
  )
  const builtIn = BUILT_IN_SONG_SOURCES.map((source) => {
    const listed = featured.get(source.id)
    featured.delete(source.id)
    return listed ? { songCount: source.songCount, ...listed } : source
  })
  const sources = [...builtIn, ...featured.values(), ...listLinkSources()]
  const replaced = new Set(sources.flatMap((source) => source.replaces ?? []))
  return sources.filter((source) => !replaced.has(source.id))
}

/** A source by id; throws when there is none. */
export function findSongSource(sourceId: string): SongSource {
  const source = listSongSources().find((s) => s.id === sourceId)
  if (!source) throw new Error(`Unknown song source: ${sourceId}`)
  return source
}
