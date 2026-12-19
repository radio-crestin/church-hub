import { prefixed } from './prefixed'
import type { ToolWriter } from './types'
import { fieldChanges, type MixFields, writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'
import type { StripTarget } from '../types'

export interface EqBand {
  /** 1-based: 4 bands on a channel, 6 on a bus or the main. */
  band: number
  /** LCut, LShv, PEQ, VEQ, HShv, HCut (the console's names). */
  type?: string
  /** Hz. */
  f?: number
  /** dB. */
  g?: number
  q?: number
}

/** A strip's EQ: on, mode, and each band's type, frequency, gain and Q. AI Mixing: /mixing-eq. */
export function setEq(
  input: { target: StripTarget; on?: boolean; mode?: string; bands?: EqBand[] },
  writer: ToolWriter,
): Promise<TrackedResult> {
  const fields: MixFields = { 'eq/on': input.on, 'eq/mode': input.mode }
  for (const { band, ...values } of input.bands ?? []) {
    Object.assign(fields, prefixed(`eq/${band}`, values))
  }
  return writeChanges(fieldChanges(input.target, fields), writer)
}
