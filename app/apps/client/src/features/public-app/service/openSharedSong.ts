import { churchBase } from './appHome'
import {
  activateChurch,
  bindingOfSlug,
  getChurchBinding,
} from './churchBinding'
import { CURRENT_BACKEND_URL } from './currentBackendUrl'
import { DEFAULT_SYNC_SERVICE_URL } from './defaultSyncServiceUrl'
import { isOwnChurchSong } from './isOwnChurchSong'
import {
  fetchSharedSong,
  type SharedSongResult,
  sharedSongLink,
} from './sharedSong'

const BASE = import.meta.env.BASE_URL

/** A song's public page, and, on a device of the church that shared it, the
 * way into the app on that song. */
export interface SharedSongOpen {
  result: SharedSongResult
  openInApp: (() => void) | null
}

/**
 * A song's link (T-177): its public page, drawn straight from the shared
 * copy, on every device: one small request, no app or library to start
 * first. On a device joined to the church that shared it, the page also
 * opens the song in the app. Null when the page is no song link. A link of
 * the older form (`/song/<id>`) of a church named since moves under the
 * church's page (`/<slug>/song/<id>`).
 */
export async function openSharedSong(): Promise<SharedSongOpen | null> {
  const link = sharedSongLink()
  if (!link) return null
  const { linkId, slug } = link
  // The church kept at the link's address first, else the open one.
  const binding = (slug && bindingOfSlug(slug)) || getChurchBinding()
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
    result.kind !== 'found' ||
    !binding ||
    !(await isOwnChurchSong(result.song, binding.churchId, linkId))
  ) {
    return { result, openInApp: null }
  }
  const appUrl = `${churchBase(binding)}songs/shared/${encodeURIComponent(result.song.songUuid)}`
  return {
    result,
    openInApp: () => {
      activateChurch(binding.churchId)
      window.location.assign(appUrl)
    },
  }
}
