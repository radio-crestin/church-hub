import { formatParamNumber } from '../../utils/formatParamNumber'
import type { EffectParamInfo } from '../types'

/** A parameter's value as read: a choice by name, a number with its unit ("2.1 s", "5k Hz"). */
export function paramValueText(param: EffectParamInfo, value: number): string {
  if (param.choices?.length)
    return param.choices[Math.round(value)] ?? String(value)
  // A ratio reads "4:1".
  if (param.unit?.startsWith(':'))
    return `${Number(value.toFixed(1))}${param.unit}`
  return formatParamNumber(value, param.unit || null)
}
