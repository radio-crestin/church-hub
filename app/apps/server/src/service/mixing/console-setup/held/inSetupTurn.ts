import { inConsoleTurn } from '../../changes/consoleTurn'
import { inRoutingTurn } from '../../hostfx/locks/inRoutingTurn'
import { getActiveConsole } from '../../tools/getActiveConsole'

/**
 * Runs a setup's apply or undo in the console's routing turn (no Host FX
 * slot or monitor is put on or taken off while it reads what they hold and
 * writes around it), then in its console turn: the routing turn first, never
 * inside a console turn. With no saved console chosen nothing holds routing,
 * so only the console turn.
 */
export function inSetupTurn<T>(step: () => Promise<T>): Promise<T> {
  const consoleId = getActiveConsole().console?.id
  return consoleId
    ? inRoutingTurn(consoleId, () => inConsoleTurn(step))
    : inConsoleTurn(step)
}
