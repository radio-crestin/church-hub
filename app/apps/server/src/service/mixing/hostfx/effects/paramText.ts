import { round } from './round'
import type { EffectParam } from '../catalog/types'

/** A value as it reads: a choice by its name, else the number. */
export function paramText(param: EffectParam, value: number): number | string {
  return param.choices?.length
    ? (param.choices[Math.round(value)] ?? value)
    : round(value, 3)
}
