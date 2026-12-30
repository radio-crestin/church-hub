import { anothersSound } from './anothersSound'
import { MixingConflictError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'
import type { ObsRequester } from '../obsRequester'

/** Refuses to change OBS's sound while another Church Hub's is in it. */
export async function requireOwnSound(obs: ObsRequester): Promise<void> {
  if (!(await anothersSound(obs))) return
  throw new MixingConflictError(
    'Another Church Hub on this computer plays its sound in OBS, so this one leaves OBS as it is. Change it there; or, if that Church Hub is gone, remove its “Church Hub · …” sources in OBS, then try again.',
    text('obsSound.otherChurchHub'),
  )
}
