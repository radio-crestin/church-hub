import type { DynamicsValues } from '../../question-ui/types'
import { compressorOutput, gateOutput } from '../../utils/dynamicsCurve'

/** A compressor's or gate's output for an input level, in dB, from its settings. */
export function dynamicsCurveOf(
  device: 'compressor' | 'gate',
  values: DynamicsValues,
): (input: number) => number {
  return device === 'gate'
    ? (input) => gateOutput(input, values)
    : (input) => compressorOutput(input, values)
}
