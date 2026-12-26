import type { FileCopier } from './FileCopier'
import { type GithubRelease, publishedRelease } from './github/publishedRelease'
import { readGithub } from './github/readGithub'
import type { ReleaseSettings } from './releaseSettings'
import type { ReleaseStore } from './releaseStore'
import { isSiteSongFile } from './songSite/isSiteSongFile'

const TAG = 'song-sources'
/** The daily workflow replaces a song file, then its checksum: both are there after this long. */
const SETTLED_MS = 2 * 60 * 1000

/**
 * Brings the song files of our `song-sources` release up to GitHub's, all at
 * once. False while they are being replaced: to be asked again soon.
 */
export async function copySongSources(
  settings: ReleaseSettings,
  store: ReleaseStore,
  copier: FileCopier
): Promise<boolean> {
  const release = await readGithub<GithubRelease>(`${settings.api}/releases/tags/${TAG}`)
  const isSettled = ({ state, updated_at }: GithubRelease['assets'][number]) =>
    state === 'uploaded' && Date.now() - Date.parse(updated_at) > SETTLED_MS
  if (!release.assets.every(isSettled)) return false
  // cantaricrestine.ro's songs are built here (songSite/).
  const files = publishedRelease(release).files.filter(({ name }) => !isSiteSongFile(name))
  const songs = await copier.copy(TAG, files)
  // One gone from the release (being replaced) stays as it is.
  await store.update((state) => ({ ...state, songs: { ...state.songs, ...songs } }))
  return true
}
