import { MixingInputError } from '../../console/mixingErrors'
import type { BuiltInEffect } from '../catalog/types'

/**
 * Engine values from a request's params: numbers in the parameter's unit
 * (kept in its range), a choice by name. Unknown parameters and values are
 * refused, naming what there is.
 */
export function engineValues(
  effect: BuiltInEffect,
  params: Record<string, number | string>,
): Record<string, number> {
  const values: Record<string, number> = {}
  for (const [id, value] of Object.entries(params)) {
    const param = effect.params.find((p) => p.id === id)
    if (!param || param.meter) {
      throw new MixingInputError(
        `${effect.name} has no parameter "${id}". It has: ${effect.params
          .filter((p) => !p.meter)
          .map((p) => p.id)
          .join(', ')}`,
      )
    }
    const choice =
      typeof value === 'string'
        ? (param.choices?.findIndex(
            (c) => c.toLowerCase() === value.trim().toLowerCase(),
          ) ?? -1)
        : -1
    const number =
      choice >= 0
        ? choice
        : typeof value === 'number'
          ? value
          : value.trim() === ''
            ? Number.NaN
            : Number(value)
    if (!Number.isFinite(number)) {
      throw new MixingInputError(
        `${effect.name} "${id}" is ${param.choices?.length ? `one of: ${param.choices.join(', ')}` : `a number from ${param.min} to ${param.max} ${param.unit}`.trim()}`,
      )
    }
    values[id] = Math.min(param.max, Math.max(param.min, number))
  }
  return values
}
