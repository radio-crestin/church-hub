import { readMixState } from '../../console/consoleConnection'
import { MixingInputError } from '../../console/mixingErrors'
import { parseTargetKey } from '../../parseTargetKey'
import type { MixStrip } from '../../types'

/** A strip as the console last reported it, by its key (`channel:3`, `main`). */
export function stripOf(key: string): MixStrip {
  const target = parseTargetKey(key)
  const state = readMixState()
  const strips = [
    ...state.channels,
    ...state.returns,
    ...state.buses,
    ...state.fxSends,
    ...state.matrices,
    ...state.extraMains,
    ...state.dcas,
    state.main,
  ]
  const strip = strips.find((s) =>
    target.kind === 'main'
      ? s.kind === 'main'
      : 'number' in target &&
        s.kind === target.kind &&
        s.number === target.number,
  )
  if (!strip) {
    throw new MixingInputError(
      `${key} isn't a strip on this console: give one like channel:3, bus:1 or main`,
    )
  }
  return strip
}
