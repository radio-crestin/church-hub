import { MixingInputError } from '../../../mixing/console/mixingErrors'
import { mixParamAddress } from '../../../mixing/console/mixValueAddress'
import { writesSetup } from '../../../mixing/console/writesSetup'
import type { ConsoleKind, MixValue } from '../../../mixing/types'
import { automationsLogger } from '../../logger'

/** A value the console has and an automation may set: never the console's setup (routing, +48V, its own settings), which a person sets. */
export function consoleTakes(
  kind: ConsoleKind,
  { target, param }: MixValue,
): boolean {
  try {
    mixParamAddress(kind, target, param)
  } catch (error) {
    if (!(error instanceof MixingInputError)) throw error
    automationsLogger.debug(
      `This mixer lacks ${JSON.stringify(target)} ${param}`,
    )
    return false
  }
  return !writesSetup([{ target, param }])
}
