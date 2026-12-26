import { songAsSaved } from './songAsSaved'
import { createLogger } from '../../utils/logger'
import { broadcastPresentationState } from '../../websocket'
import { broadcastHereOnly } from '../live-sync/applyLiveState'
import { isFollowingRemoteLive, isShowingOwnLive } from '../live-sync/liveShown'
import {
  getPresentationState,
  getUniqueUpdatedAt,
} from '../presentation/presentation-state'
import { changePresentationRow } from '../presentation/state/presentationRow'

const logger = createLogger('presented-song')

/**
 * The screens show a copy of the presented song, kept in memory: takes it
 * again from the library once songs were written there, by whoever and
 * however (`songIds`; any song, when not said), and sends it to the screens
 * if it changed. The slide being sung stays, wherever it is in the song now.
 *
 * `savedHere`: someone saved it on this device, which tells the church's
 * other devices. A song that came with a sync reaches each of them the same
 * way, so there only the device that presents it does.
 */
export function refreshPresentedSong(
  songIds?: readonly number[],
  { savedHere = false } = {},
): void {
  try {
    const { temporaryContent: content, updatedAt } = getPresentationState()
    if (content?.type !== 'song') return
    const { songId, scheduleId } = content.data
    // In a program, another of its songs moves this one's place in it.
    if (songIds && !songIds.includes(songId) && !scheduleId) return

    const song = songAsSaved(content.data, {
      presentedElsewhere: isFollowingRemoteLive() && !savedHere,
    })
    if (!song || JSON.stringify(song) === JSON.stringify(content.data)) return

    changePresentationRow({
      temporaryContent: JSON.stringify({ ...content, data: song }),
      // Only a save here is news to the church (createLiveSession).
      updatedAt: savedHere ? getUniqueUpdatedAt() : updatedAt + 1,
    })
    const send =
      savedHere || isShowingOwnLive()
        ? broadcastPresentationState
        : broadcastHereOnly
    send(getPresentationState())
    logger.info(`The song on the screens changed: ${song.songId}`)
  } catch (error) {
    logger.error(`The song on the screens was not refreshed: ${error}`)
  }
}
