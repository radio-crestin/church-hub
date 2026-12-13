import { fetchLibrarySongs } from '~/features/public-app/service/publicLibrary'
import { upsertSong } from '~/features/songs/service/songs'
import type { ChurchHubLibrary } from './readChurchHubLibrary'
import { librarySongInput } from '../utils/librarySongInput'

/** A song of Church Hub's library, read from its shard, added to this library. */
export async function addLibrarySong(
  { manifestUrl, manifest }: ChurchHubLibrary,
  songId: string,
): Promise<void> {
  const [song] = await fetchLibrarySongs(manifestUrl, manifest, [songId])
  if (!song) throw new Error(`No song ${songId} in the library`)
  const result = await upsertSong(librarySongInput(song.xml))
  if (!result.success) throw new Error(result.error ?? 'Adding the song failed')
}
