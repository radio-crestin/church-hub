import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import { programsPanelLoads } from '~/features/schedules/loaders/programsPanelLoads'
import { bookmarkNotesQuery } from '../hooks/useBookmarkNotes'
import { categoriesQuery } from '../hooks/useCategories'
import { similarSongsQuery } from '../hooks/useSimilarSongs'
import { songQuery } from '../hooks/useSong'
import { songBookmarksQuery } from '../hooks/useSongBookmarks'
import { songGroupQuery } from '../hooks/useSongGroup'

/** A song page's first screen: the song, its versions, Marcaje and Programe. */
export function warmSongPage(songId: number): Promise<void> {
  return warmFirstScreen([
    cacheQuery(songQuery(songId)),
    cacheQuery(songGroupQuery(songId)),
    cacheQuery(similarSongsQuery(songId)),
    cacheQuery(categoriesQuery()),
    cacheQuery(songBookmarksQuery()),
    cacheQuery(bookmarkNotesQuery()),
    ...programsPanelLoads(),
  ])
}
