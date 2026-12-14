import type { MixParamValue, MixValue } from '../types'

/** A parameter's value as the console reports it ('ON'/'OFF', dB, a setting's own value) as a mix value's (true/false, dB, the same). */
export function fromConsoleValue(
  param: MixValue['param'],
  value: string | number,
): MixParamValue {
  if (param === 'on') return value === 'ON'
  if (param === 'level') return Number(value)
  return value
}
