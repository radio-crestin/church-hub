import { getRawDatabase } from '../../../db'
import { runHeavyJob } from '../../heavy-work/runHeavyJob'
import { libraryIndexGeneration } from '../../songs/song-versions/libraryVersionIndex'
import type { SongSuggestion } from '../types'

let last: { version: string; suggestions: Promise<SongSuggestion[]> } | null =
  null

/**
 * Changes with the songs, the library's files and their links. The songs are
 * counted in memory: finding the last one changed reads them all.
 */
function readLibraryVersion() {
  return getRawDatabase()
    .query<{ files: number; version: string }, [number]>(`
      SELECT
        (SELECT count(*) FROM music_files) AS files,
        json_array(
          ?,
          (SELECT json_array(count(*), max(id)) FROM music_files),
          (SELECT json_array(count(*), sum(status = 'confirmed'), max(updated_at))
             FROM song_music_links)
        ) AS version`)
    .get(libraryIndexGeneration())
}

/**
 * The song each file of the library without one seems to play: found again,
 * in a helper, once the songs, the files or their links changed.
 */
export async function getSongSuggestions(): Promise<SongSuggestion[]> {
  const library = readLibraryVersion()
  if (!library?.files) return []
  if (last?.version !== library.version) {
    const suggestions = runHeavyJob<SongSuggestion[]>('song-suggestions', null)
    last = { version: library.version, suggestions }
    // Not found this time: the next to ask tries again.
    const asked = last
    suggestions.catch(() => {
      if (last === asked) last = null
    })
  }
  return last.suggestions
}
