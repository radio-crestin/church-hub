import type { MixParamInfo } from '../../types'
import type { PictureValue } from '../types'

/**
 * A block's parameters with the picture's values put in, before or after:
 * the rest as the console has them now. A value with no before (a
 * proposal's) keeps the console's.
 */
export function valuesAt(
  params: MixParamInfo[],
  values: PictureValue[],
  when: 'before' | 'after',
): MixParamInfo[] {
  return params.map((info) => {
    const value = values.find((v) => v.param === info.param)
    const next = value?.[when]
    return next === undefined ? info : { ...info, value: next }
  })
}
