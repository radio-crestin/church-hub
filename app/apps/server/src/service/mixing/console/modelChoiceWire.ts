import type { ConsoleSession } from './consoleSession'
import { MixingInputError } from './mixingErrors'
import { modelParamDef } from './modelParamDef'
import { settingRefusal } from './settingRefusal'
import { mixerFamily } from '../family/mixerFamily'

/**
 * A model's setting as the console takes it, by the model its block holds
 * when it is written: a choice given as its word ("1/4", as the change log
 * keeps it, so an undo writes it back) is written as its index. Anything
 * else goes as it is; on a WING, a number its model hasn't throws
 * MixingInputError, as one out of a named parameter's range does.
 */
export function modelChoiceWire(
  session: ConsoleSession,
  address: string,
  wire: string | number,
): string | number {
  const def = modelParamDef(session, address)
  if (!def) return wire
  const checked =
    typeof wire === 'string'
      ? def.choice
      : mixerFamily(session.address.kind) === 'wing'
  const refusal = checked && settingRefusal(def, wire)
  if (refusal) throw new MixingInputError(refusal)
  return def.choice && typeof wire === 'string'
    ? (def.choices?.indexOf(wire) ?? -1)
    : wire
}
