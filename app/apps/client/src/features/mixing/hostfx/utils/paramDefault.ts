import type { EffectParamInfo } from '../types'

/** A parameter's reset value as a number: a choice's default is given by name. */
export function paramDefault(param: EffectParamInfo): number {
  if (typeof param.default === 'number') return param.default
  const index = param.choices?.indexOf(param.default ?? '') ?? -1
  return Math.max(0, index)
}
