import type { MixValue } from '../types'

/** A parameter's value as the console reports it ('ON'/'OFF', dB) as a mix value's (true/false, dB). */
export function fromConsoleValue(
  param: MixValue['param'],
  value: string | number,
): boolean | number {
  return param === 'on' ? value === 'ON' : Number(value)
}
