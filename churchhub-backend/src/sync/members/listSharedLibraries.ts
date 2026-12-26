import { BUILT_IN_SONG_SOURCE_CONFIGS } from '@church-hub/built-in-song-sources'
import { churchOfLibrary } from '../../library/churchOfLibrary'
import { readManifest } from '../../library/readManifest'
import { mapWithLimit } from '../../utils/mapWithLimit'
import type { SyncStore } from '../state/ChurchState'
import { readChurch } from '../state/readChurch'

const LIBRARIES_PREFIX = 'libraries/'
const MANIFEST_SUFFIX = '/manifest.json'
export const LIBRARIES_PAGE_SIZE = 100
const READS_IN_FLIGHT = 16

/** A shared song library, as a Church Hub super admin sees it. */
export interface SharedLibrary {
  sourceId: string
  name: string
  publisher: string | null
  /** In the public catalog; false: unlisted, reached by its link only. */
  listed: boolean
  songCount: number
  /** When it was last published (ISO 8601), as its manifest says. */
  updatedAt: string | null
  /** The church that shares it; null for Church Hub's own (curated) ones. */
  churchId: string | null
  churchName: string | null
}

/** Church Hub's own library, not published here: as the apps ship it. */
const builtInLibrary = (sourceId: string): SharedLibrary | null => {
  const source = BUILT_IN_SONG_SOURCE_CONFIGS.find(({ id }) => id === sourceId)
  if (!source) return null
  return {
    sourceId,
    name: source.name,
    publisher: 'Church Hub',
    listed: true,
    songCount: source.songCount ?? 0,
    updatedAt: null,
    churchId: null,
    churchName: null,
  }
}

/**
 * Every shared library: first the ones Church Hub offers every app (as
 * published here, else as the apps ship them), then the published ones
 * (listed and unlisted), a page at a time in id order: its manifest, and the
 * church it belongs to (each church's state read once per page).
 */
export async function listSharedLibraries(
  store: SyncStore,
  cursor: string | null
): Promise<{ libraries: SharedLibrary[]; nextCursor: string | null }> {
  const builtInIds = BUILT_IN_SONG_SOURCE_CONFIGS.map(({ id }) => id)
  const ids = (await store.bucket.list(LIBRARIES_PREFIX))
    .filter((key) => key.endsWith(MANIFEST_SUFFIX))
    .map((key) => key.slice(LIBRARIES_PREFIX.length, -MANIFEST_SUFFIX.length))
    .filter((id) => !id.includes('/') && !builtInIds.includes(id))
    .sort()
  const start = cursor ? ids.findIndex((id) => id > cursor) : 0
  const from = start === -1 ? ids.length : start
  const page = ids.slice(from, from + LIBRARIES_PAGE_SIZE)
  const churchNames = new Map<string, Promise<string | null>>()
  const churchName = (churchId: string) => {
    if (!churchNames.has(churchId)) {
      churchNames.set(
        churchId,
        readChurch(store, churchId).then((church) => {
          const state = church?.state
          const server = state?.devices.find((d) => d.isServer && d.revokedAt === null)
          return state?.profile?.name ?? server?.name ?? null
        })
      )
    }
    return churchNames.get(churchId) as Promise<string | null>
  }
  const libraries = await mapWithLimit(cursor ? page : [...builtInIds, ...page], READS_IN_FLIGHT, async (sourceId) => {
    const [found, churchId] = await Promise.all([
      readManifest(store.bucket, sourceId),
      churchOfLibrary(store, sourceId),
    ])
    if (!found) return builtInLibrary(sourceId)
    const { manifest } = found
    return {
      sourceId,
      name: manifest.name || sourceId,
      publisher: manifest.publisher || null,
      listed: manifest.listed === true,
      songCount: manifest.songCount ?? manifest.songs.length,
      updatedAt: manifest.updatedAt ?? null,
      churchId,
      churchName: churchId ? await churchName(churchId) : null,
    }
  })
  const last = page.at(-1)
  return {
    libraries: libraries.filter((library): library is SharedLibrary => library !== null),
    nextCursor: last && from + page.length < ids.length ? last : null,
  }
}
