import type { ParameterMetadata } from '@church-hub/mixer-osc'

import { parameterMeta } from './consoleParameters'
import { MixingInputError } from './mixingErrors'
import { mixParamOfAddress } from './mixParamOfAddress'
import { mixParamAddress } from './mixValueAddress'
import { isSwitch, toConsoleValue } from './paramValue'
import { isFxParAddress } from './xairFxParamDef'
import type { ConsoleKind, MixValue } from '../types'

export interface ResolvedMixValue {
  /** The value with its parameter by its one name (`on`, not `mix/on`; a strip, not its `console` address). */
  change: MixValue
  address: string
  meta: ParameterMetadata
  /** The value as the console takes it. */
  /** The value as the console takes it; an X Air effect's choice by its word, written as its index (fxChoiceWire). */
  wire: string | number
}

/** Where a mix value goes on this console and what it writes there; throws MixingInputError for what the console can't take. */
export function resolveMixValue(
  kind: ConsoleKind,
  value: MixValue,
): ResolvedMixValue {
  const address = mixParamAddress(kind, value.target, value.param)
  const meta = parameterMeta(kind, address) as ParameterMetadata
  if (meta.readonly) {
    throw new MixingInputError(`${meta.description} can't be changed`)
  }
  // A switch as the console names it ('ON') is the same as Mixing's (true).
  const given =
    isSwitch(meta) && (value.value === 'ON' || value.value === 'OFF')
      ? value.value === 'ON'
      : value.value
  // An X Air effect's choice by its word ("1/4", as the log keeps it): its index depends on the effect the slot holds when it is written.
  const choice =
    kind === 'xair' && isFxParAddress(address) && typeof given === 'string'
  return {
    change: { ...mixParamOfAddress(address), value: given },
    address,
    meta,
    wire: choice ? given : toConsoleValue(meta, given),
  }
}
