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

/**
 * Every published shared library (listed and unlisted), a page at a time
 * in id order: its manifest, and the church it belongs to (each church's
 * state read once per page).
 */
export async function listSharedLibraries(
  store: SyncStore,
  cursor: string | null
): Promise<{ libraries: SharedLibrary[]; nextCursor: string | null }> {
  const ids = (await store.bucket.list(LIBRARIES_PREFIX))
    .filter((key) => key.endsWith(MANIFEST_SUFFIX))
    .map((key) => key.slice(LIBRARIES_PREFIX.length, -MANIFEST_SUFFIX.length))
    .filter((id) => !id.includes('/'))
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
  const libraries = await mapWithLimit(page, READS_IN_FLIGHT, async (sourceId) => {
    const [found, churchId] = await Promise.all([
      readManifest(store.bucket, sourceId),
      churchOfLibrary(store, sourceId),
    ])
    if (!found) return null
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
