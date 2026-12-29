import { modelParams } from './modelParams'
import { prefixed } from './prefixed'
import type { ToolWriter } from './types'
import { fieldChanges, type MixFields, writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'
import type { StripTarget } from '../types'

export interface EqBand {
  /** 1-based: 4 bands on a channel, 6 on a bus or the main; a WING's channel 6, its mixes 8. */
  band: number
  /** LCut, LShv, PEQ, VEQ, HShv, HCut (the console's names). */
  type?: string
  /** Hz. */
  f?: number
  /** dB. */
  g?: number
  q?: number
}

export interface EqInput {
  target: StripTarget
  on?: boolean
  /** As the console names it; an X Air bus or the main: PEQ, GEQ or TEQ; a WING's EQ model (STD, SOUL…). */
  mode?: string
  /** The parameters of a WING's EQ model other than STD, by number (1-based). */
  params?: Record<string, number | string>
  bands?: EqBand[]
  /** An X Air bus's or the main's graphic EQ: band (XAIR_GEQ_BANDS: "250", "3k15") → dB. */
  geq?: Record<string, number | undefined>
}

/** A strip's EQ: on, mode, each band's type, frequency, gain and Q, and an X Air bus's or main's graphic EQ. AI Mixing: /mixing-eq. */
export function setEq(
  input: EqInput,
  writer: ToolWriter,
): Promise<TrackedResult> {
  const fields: MixFields = {
    'eq/on': input.on,
    'eq/mode': input.mode,
    ...prefixed('eq', modelParams(input.params)),
    ...prefixed('geq', input.geq ?? {}),
  }
  for (const { band, ...values } of input.bands ?? []) {
    Object.assign(fields, prefixed(`eq/${band}`, values))
  }
  return writeChanges(fieldChanges(input.target, fields), writer)
}
