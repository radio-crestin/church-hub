import {
  cacheInfiniteQuery,
  cacheQuery,
} from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import { programsPanelLoads } from '~/features/schedules/loaders/programsPanelLoads'
import { songsShownQuery } from '~/features/songs-shown/hooks/useSongsShown'
import { bookmarkNotesQuery } from '../hooks/useBookmarkNotes'
import { songBookmarksQuery } from '../hooks/useSongBookmarks'
import { songsInfiniteQuery } from '../hooks/useSongsInfinite'
import { storedSongListFilters } from '../utils/storedSongListFilters'

/** The songs page's first screen: the list as filtered last, Marcaje, Istoric, Programe. */
export function warmSongsPage(): Promise<void> {
  return warmFirstScreen([
    cacheInfiniteQuery(songsInfiniteQuery(storedSongListFilters())),
    cacheQuery(songBookmarksQuery()),
    cacheQuery(bookmarkNotesQuery()),
    cacheInfiniteQuery(songsShownQuery()),
    ...programsPanelLoads(),
  ])
}
