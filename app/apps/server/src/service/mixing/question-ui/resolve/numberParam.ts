import type { MixParamInfo } from '../../console/readTargetParams'

/** A parameter's number, or the fallback when the console has none (or another kind of value). */
export function numberParam(
  params: Map<string, MixParamInfo>,
  param: string,
  fallback: number,
): number {
  const value = params.get(param)?.value
  return typeof value === 'number' ? value : fallback
}
