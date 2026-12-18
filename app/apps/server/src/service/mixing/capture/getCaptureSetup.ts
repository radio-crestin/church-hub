import { findCaptureSetup } from './findCaptureSetup'
import { readCaptureSetups } from './readCaptureSetups'
import type { CaptureSetup } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** The setup an id or a name stands for; an error naming the saved setups otherwise. */
export function getCaptureSetup(idOrName: string): CaptureSetup {
  const setup = findCaptureSetup(idOrName)
  if (setup) return setup
  const known = readCaptureSetups().map((s) => `"${s.id}" (${s.name})`)
  throw new MixingInputError(
    `No capture setup "${idOrName}". Saved setups: ${known.join(', ') || 'none'} (capture_list_setups)`,
  )
}
