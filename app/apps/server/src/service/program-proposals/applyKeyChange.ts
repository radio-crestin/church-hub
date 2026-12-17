import type { KeyChange } from './types'
import { broadcastSongUpdated } from '../../websocket'
import { ProposalError } from '../proposals'
import { resolveSongEditor } from '../song-history/resolveSongEditor'
import { saveSongWithHistory } from '../song-history/saveSongWithHistory'
import { getSongById } from '../songs'
import { updateSearchIndex } from '../songs/search'

/**
 * Sets an approved key on its song, in the song's history as the
 * approver's edit, like a key changed in the song editor.
 * @throws ProposalError 409 when the song is gone
 */
export function applyKeyChange(
  change: KeyChange,
  approverId: number | undefined,
): void {
  const song = getSongById(change.songId)
  if (!song) throw new ProposalError(409, 'The song is no longer there')
  const saved = saveSongWithHistory(
    { id: song.id, title: song.title, keyLine: change.keyLine },
    resolveSongEditor(approverId),
  )
  if (!saved) throw new Error('Could not save the key')
  updateSearchIndex(saved.id)
  broadcastSongUpdated(saved.id)
}
