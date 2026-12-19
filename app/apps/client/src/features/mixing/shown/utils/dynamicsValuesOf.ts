import type { DynamicsValues } from '../../question-ui/types'
import type { MixParamInfo } from '../../types'
import { findParam } from '../../utils/deviceChain'
import { ratioValue } from '../../utils/dynamicsCurve'

const GATE_MODES = new Set(['EXP2', 'EXP3', 'EXP4', 'GATE', 'DUCK'])

const numberAt = (params: MixParamInfo[], param: string, fallback: number) => {
  const value = findParam(params, param)?.value
  return typeof value === 'number' ? value : fallback
}

/** A strip's compressor (dyn/*) or gate (gate/*) settings, as its transfer curve is drawn from them. */
export function dynamicsValuesOf(
  params: MixParamInfo[],
  device: 'compressor' | 'gate',
): DynamicsValues {
  const base: DynamicsValues = {
    threshold: 0,
    ratio: 1,
    knee: 0,
    expander: false,
    range: 60,
    mode: 'GATE',
  }
  if (device === 'gate') {
    const mode = String(findParam(params, 'gate/mode')?.value)
    return {
      ...base,
      threshold: numberAt(params, 'gate/thr', -80),
      range: numberAt(params, 'gate/range', 60),
      mode: GATE_MODES.has(mode) ? (mode as DynamicsValues['mode']) : 'GATE',
    }
  }
  const ratio = findParam(params, 'dyn/ratio')?.value
  return {
    ...base,
    threshold: numberAt(params, 'dyn/thr', 0),
    ratio: ratioValue(typeof ratio === 'string' ? ratio : null),
    knee: numberAt(params, 'dyn/knee', 0),
    expander: findParam(params, 'dyn/mode')?.value === 'EXP',
  }
}
