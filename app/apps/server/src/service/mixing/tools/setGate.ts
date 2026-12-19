import { prefixed } from './prefixed'
import type { ToolWriter } from './types'
import { fieldChanges, writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'
import type { StripTarget } from '../types'

export interface GateInput {
  target: StripTarget
  on?: boolean
  /** EXP2, EXP3, EXP4, GATE or DUCK. */
  mode?: string
  /** dB. */
  thr?: number
  /** dB. */
  range?: number
  /** ms. */
  attack?: number
  hold?: number
  release?: number
  /** The key source (ducking music under speech). */
  keysrc?: number | string
  filter?: { on?: boolean; type?: string; f?: number }
}

/** A channel's gate, expander or ducker. AI Mixing: /mixing-gate. */
export function setGate(
  { target, filter, ...values }: GateInput,
  writer: ToolWriter,
): Promise<TrackedResult> {
  return writeChanges(
    fieldChanges(target, {
      ...prefixed('gate', values),
      ...prefixed('gate/filter', filter ?? {}),
    }),
    writer,
  )
}
