import { useTargetParams } from './useTargetParams'
import type { MixParamInfo, MixTarget } from '../types'

/**
 * An effect setting's name, unit and choices as the effect in its slot has
 * them (`par/03` of a delay is "Mode"); undefined for any other parameter.
 * Shares the effect's parameters with the rack showing it.
 */
export function useFxParamInfo(
  target: MixTarget,
  param: string,
): MixParamInfo | undefined {
  const fx = target.kind === 'fx' && /^par\/\d{2}$/.test(param)
  const params = useTargetParams(fx ? target : null)
  return fx ? params.data?.find((info) => info.param === param) : undefined
}
