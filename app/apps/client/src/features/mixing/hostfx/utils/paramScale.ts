import { linearScale, logScale, type ValueScale } from '../../utils/valueScale'
import type { EffectParamInfo } from '../types'

/** A step that gives about a hundred positions, rounded to a tidy number. */
function tidyStep(span: number): number {
  const raw = span / 100
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? raw
}

/** How an effect parameter turns: a choice by its steps, a frequency or time over octaves, the rest evenly. */
export function paramScale(param: EffectParamInfo): ValueScale {
  if (param.choices?.length) return linearScale(0, param.choices.length - 1, 1)
  const min = param.min ?? 0
  const max = param.max ?? 1
  const octaves =
    (param.unit === 'Hz' || param.unit === 'ms') && min > 0 && max / min >= 20
  return octaves
    ? logScale(min, max)
    : linearScale(min, max, tidyStep(max - min))
}
