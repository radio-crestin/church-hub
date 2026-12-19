import type { ParamDesc, ParamSet } from './types'
import { MixingInputError } from '../../console/mixingErrors'

/** The engine's ParamSet for a value: a number in the plug-in's units, a choice by name, or text it parses ("-12 dB"). */
export function paramSet(
  param: ParamDesc,
  value: number | string,
  pluginName: string,
): ParamSet {
  if (param.readOnly)
    throw new MixingInputError(`${pluginName} "${param.name}" is read-only.`)
  const id = String(param.id)
  if (typeof value === 'number') return { param: id, value }
  const trimmed = value.trim()
  const choice =
    param.choices?.findIndex(
      (c) => c.toLowerCase() === trimmed.toLowerCase(),
    ) ?? -1
  if (choice >= 0 && param.steps > 0) {
    return {
      param: id,
      value: param.min + (choice * (param.max - param.min)) / param.steps,
    }
  }
  if (trimmed !== '' && Number.isFinite(Number(trimmed)))
    return { param: id, value: Number(trimmed) }
  return { param: id, text: trimmed }
}
