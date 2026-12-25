import { MixingConflictError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'
import { isSyncTestRunning } from '../run/isSyncTestRunning'

let switching = false

/** OBS's sound is being switched, or OBS put back, now. */
export const isSwitchingObs = (): boolean => switching

/** One switch of OBS's sound at a time, and none under a camera test, which measures the sound it began with. */
export async function switchingObs(work: () => Promise<void>): Promise<void> {
  if (switching) {
    throw new MixingConflictError(
      "OBS's sound is being switched already.",
      text('obsSound.switching'),
    )
  }
  if (isSyncTestRunning()) {
    throw new MixingConflictError(
      'A camera test is running: the sound can be switched once it ends.',
      text('obsSound.measuring'),
    )
  }
  switching = true
  try {
    await work()
  } finally {
    switching = false
  }
}
