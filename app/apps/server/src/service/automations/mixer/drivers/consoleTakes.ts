import { MixingInputError } from '../../../mixing/console/mixingErrors'
import { resolveMixValue } from '../../../mixing/console/resolveMixValue'
import { writesSetup } from '../../../mixing/console/writesSetup'
import type { ConsoleKind, MixValue } from '../../../mixing/types'
import { automationsLogger } from '../../logger'

/** A value the console has and can be set to, and an automation may set: never the console's setup (routing, +48V, its own settings), which a person sets. */
export function consoleTakes(kind: ConsoleKind, value: MixValue): boolean {
  try {
    resolveMixValue(kind, value)
  } catch (error) {
    if (!(error instanceof MixingInputError)) throw error
    automationsLogger.debug(
      `This mixer can't take ${JSON.stringify(value)}: ${error.message}`,
    )
    return false
  }
  return !writesSetup([value])
}
