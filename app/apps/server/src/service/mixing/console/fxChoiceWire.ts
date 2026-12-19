import type { ConsoleSession } from './consoleSession'
import { MixingInputError } from './mixingErrors'
import { xairFxParamDef } from './xairFxParamDef'

/**
 * An X Air effect's choice as the console takes it: the word the change log
 * keeps ("1/4") as its index in the effect the slot holds as it is written,
 * which may be the one an earlier write of the same batch loaded (an undo
 * puts the type back first). Any other value is written as it is.
 */
export function fxChoiceWire(
  session: ConsoleSession,
  address: string,
  wire: string | number,
): string | number {
  if (typeof wire !== 'string') return wire
  const def = xairFxParamDef(session, address)
  if (!def?.choice) return wire
  const index = def.choices?.indexOf(wire) ?? -1
  if (index < 0) {
    throw new MixingInputError(
      `${def.name} is one of ${def.choices?.join(', ')}`,
    )
  }
  return index
}
