import { getChurchBinding } from './churchBinding'
import { CURRENT_BACKEND_URL } from './currentBackendUrl'
import { DEFAULT_SYNC_SERVICE_URL } from './defaultSyncServiceUrl'
import { isOwnChurchSong } from './isOwnChurchSong'
import {
  fetchSharedSong,
  type SharedSongResult,
  sharedSongLink,
} from './sharedSong'

const BASE = import.meta.env.BASE_URL

/**
 * A song's link (T-177): its public page, or, on a device joined to the
 * church that shared it, the song in the app (null: the app starts, on
 * the song). Null too when the page is no song link. A link of the older
 * form (`/song/<id>`) of a church named since moves under the church's
 * page (`/<slug>/song/<id>`).
 */
export async function openSharedSong(): Promise<SharedSongResult | null> {
  const link = sharedSongLink()
  if (!link) return null
  const { linkId, slug } = link
  const binding = getChurchBinding()
  // A link under a church's page names its service only when it isn't
  // the current backend.
  const serviceUrl =
    new URLSearchParams(window.location.search).get('s') ??
    (slug ? CURRENT_BACKEND_URL : null) ??
    binding?.serviceUrl ??
    DEFAULT_SYNC_SERVICE_URL
  const result = await fetchSharedSong(serviceUrl, linkId)
  if (result.kind === 'found' && result.song.slug && !slug) {
    window.history.replaceState(
      null,
      '',
      `${BASE}${result.song.slug}/song/${linkId}${window.location.search}`,
    )
  }
  if (
    result.kind === 'found' &&
    binding &&
    (await isOwnChurchSong(result.song, binding.churchId, linkId))
  ) {
    window.history.replaceState(
      null,
      '',
      `${BASE}songs/shared/${encodeURIComponent(result.song.songUuid)}`,
    )
    return null
  }
  return result
}
