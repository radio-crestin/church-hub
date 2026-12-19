import { restoreTapsInTurn } from './restoreTapsInTurn'
import { inConsoleTurn } from '../../changes/consoleTurn'
import { inRoutingTurn } from '../../hostfx/locks/inRoutingTurn'
import type { MixWriter } from '../../tools/types'

/** Puts back what the capture changed, in the console's routing turn and then its console turn, as applyTaps took them. */
export function restoreTaps(consoleId: string, writer: MixWriter) {
  return inRoutingTurn(consoleId, () =>
    inConsoleTurn(() => restoreTapsInTurn(writer)),
  )
}
