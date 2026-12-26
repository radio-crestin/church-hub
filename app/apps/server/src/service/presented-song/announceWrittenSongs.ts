import { refreshPresentedSong } from './refreshPresentedSong'
import { tellPagesSongsChanged } from './tellPagesSongsChanged'
import { noticeSongsIndexed } from '../songs/noticeSongsIndexed'

/**
 * Many songs were written at once (an import, a source's sync, a restored
 * library), mostly by a heavy job's process: whatever this process and the
 * open pages keep of them is taken again, the song on the screens first.
 */
export function announceWrittenSongs(songIds: readonly number[] | 'all'): void {
  refreshPresentedSong(songIds === 'all' ? undefined : songIds)
  void noticeSongsIndexed(songIds)
  tellPagesSongsChanged()
}
