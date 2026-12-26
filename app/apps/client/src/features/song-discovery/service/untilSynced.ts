import { HEAVY_JOB_STOPPED, heavyJobErrorText } from '~/utils/heavyJobErrorText'
import { getSongUpdates, type SongUpdatesState } from './songUpdatesApi'

const POLL_MS = 1000

/**
 * A long sync goes on after its request was answered: follows it to its end,
 * telling `onState` how far it is. Throws when it stopped before that.
 */
export async function untilSynced(
  answer: Promise<SongUpdatesState>,
  onState: (state: SongUpdatesState) => void,
): Promise<SongUpdatesState> {
  let state = await answer
  while (state.syncing) {
    onState(state)
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
    state = await getSongUpdates()
  }
  if (state.stopped && state.stopped !== 'check') {
    onState(state)
    throw new Error(heavyJobErrorText(HEAVY_JOB_STOPPED))
  }
  return state
}
