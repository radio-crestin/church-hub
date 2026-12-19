import type { ConsoleSession } from './consoleSession'
import { MixingInputError } from './mixingErrors'
import { xairFxParamDef } from './xairFxParamDef'

/**
 * An X Air effect setting as the console takes it, by the effect its slot
 * holds when it is written: a choice given as its word ("1/4", as the change
 * log keeps it, so an undo writes it back) is written as its index. Anything
 * else goes as it is.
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
