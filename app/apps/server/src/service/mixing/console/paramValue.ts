import type { ParameterMetadata } from '@church-hub/mixer-osc'

import { MixingInputError } from './mixingErrors'
import type { MixParamValue } from '../types'

/** A switch the console names OFF/ON: a boolean in Mixing. */
export function isSwitch(meta: ParameterMetadata | undefined): boolean {
  const type = meta?.type
  return (
    type?.kind === 'enum' &&
    type.values.length === 2 &&
    type.values[0] === 'OFF' &&
    type.values[1] === 'ON'
  )
}

/** A value as the console reports it ('ON', 'HP12', -6.5) as Mixing's (true, 'HP12', -6.5). */
export function fromConsoleValue(
  meta: ParameterMetadata | undefined,
  value: string | number,
): MixParamValue {
  if (isSwitch(meta)) return value === 'ON'
  if (meta?.type.kind === 'enum' || meta?.type.kind === 'string') {
    return String(value)
  }
  return Number(value)
}

function numberRange(meta: ParameterMetadata): [number, number] | null {
  const type = meta.type
  switch (type.kind) {
    case 'linf':
    case 'logf':
    case 'int':
      // An EQ band's Q runs from 10 down to 0.3: its min is above its max.
      return [Math.min(type.min, type.max), Math.max(type.min, type.max)]
    case 'level':
      return [type.minDb, type.maxDb]
    case 'bitmap':
      return [0, 2 ** type.bits - 1]
    default:
      return null
  }
}

/**
 * Mixing's value as the console takes it, checked against the parameter's
 * type and range; throws MixingInputError for a value it can't take.
 */
export function toConsoleValue(
  meta: ParameterMetadata,
  value: MixParamValue,
): string | number {
  const what = meta.description
  if (isSwitch(meta)) {
    if (typeof value === 'boolean') return value ? 'ON' : 'OFF'
    throw new MixingInputError(`${what} is a switch: true or false`)
  }
  const type = meta.type
  if (type.kind === 'string') {
    if (typeof value === 'string') return value
    throw new MixingInputError(`${what} is text`)
  }
  if (type.kind === 'enum') {
    if (typeof value === 'string' && type.values.includes(value)) return value
    throw new MixingInputError(`${what} is one of ${type.values.join(', ')}`)
  }
  const range = numberRange(meta)
  if (typeof value !== 'number' || !Number.isFinite(value) || !range) {
    throw new MixingInputError(`${what} is a number`)
  }
  const [min, max] = range
  const whole = type.kind === 'int' || type.kind === 'bitmap'
  if (value < min || value > max || (whole && !Number.isInteger(value))) {
    throw new MixingInputError(
      `${what}: ${value} is out of range (${min} to ${max})`,
    )
  }
  return value
}
