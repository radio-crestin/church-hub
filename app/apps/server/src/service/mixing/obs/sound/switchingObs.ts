import { MixingConflictError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'

let switching = false

/** One switch of OBS's sound at a time: a second one meanwhile is refused. */
export async function switchingObs(work: () => Promise<void>): Promise<void> {
  if (switching) {
    throw new MixingConflictError(
      "OBS's sound is being switched already.",
      text('obsSound.switching'),
    )
  }
  switching = true
  try {
    await work()
  } finally {
    switching = false
  }
}
