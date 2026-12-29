import { modelParams } from './modelParams'
import { prefixed } from './prefixed'
import type { ToolWriter } from './types'
import { fieldChanges, writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'
import type { StripTarget } from '../types'

export interface DynamicsInput {
  target: StripTarget
  on?: boolean
  /** COMP or EXP; a WING's compressor model. */
  mode?: string
  /** The parameters of a WING's compressor model other than COMP, by number (1-based). */
  params?: Record<string, number | string>
  /** Detector: PEAK or RMS; envelope: LIN or LOG. */
  det?: string
  env?: string
  /** dB. */
  thr?: number
  /** As the console names it: 1.1, 1.5, 2.0, 3.0, 4.0, 7.0, 10, 20, 100. */
  ratio?: string
  knee?: number
  /** Make-up gain, dB. */
  mgain?: number
  /** ms. */
  attack?: number
  hold?: number
  release?: number
  /** Parallel compression: the dry/wet mix, %. */
  mix?: number
  auto?: boolean
  /** The key source, as the console numbers or names it (a side-chain from another channel): routing, so `mixing.setup`. */
  keysrc?: number | string
  /** The side-chain filter (de-essing: a high band). */
  filter?: { on?: boolean; type?: string; f?: number }
}

/** A strip's compressor (dynamics). AI Mixing: /mixing-compressor. */
export function setDynamics(
  { target, filter, params, ...values }: DynamicsInput,
  writer: ToolWriter,
): Promise<TrackedResult> {
  return writeChanges(
    fieldChanges(target, {
      ...prefixed('dyn', { ...values, ...modelParams(params) }),
      ...prefixed('dyn/filter', filter ?? {}),
    }),
    writer,
  )
}
