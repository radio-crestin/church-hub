import { refreshPresentedSong } from './refreshPresentedSong'
import { broadcastSongUpdated } from '../../websocket'
import { updateSearchIndex } from '../songs/search'

/** A song was saved here: the search, every page and the screens take it. */
export function announceSavedSong(songId: number): void {
  updateSearchIndex(songId)
  broadcastSongUpdated(songId)
  refreshPresentedSong([songId], { savedHere: true })
}
