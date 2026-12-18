import { compareMics, type MicResult } from './levels/compareMics'
import { round1 } from './levels/levelStats'
import type { InputVerdict } from './levels/types'

export interface MicTableRow {
  step: number
  label: string
  channel: number
  model?: string
  gainDb?: number
  trimDb?: number
  activeDbfs: number
  normalisedDbfs?: number
  deviationDb?: number
  verdict: InputVerdict
  outlier?: string
}

/** The wrap-up table: every mic checked, its level with the gain taken out and how far it sits from its model's median. */
export function micTable(results: MicResult[]): MicTableRow[] {
  return compareMics(results)
    .sort((a, b) => a.step - b.step)
    .map((mic) => ({
      step: mic.step,
      label: mic.label,
      channel: mic.channel,
      ...(mic.model && { model: mic.model }),
      ...(mic.gainDb !== undefined && { gainDb: mic.gainDb }),
      ...(mic.trimDb ? { trimDb: mic.trimDb } : {}),
      activeDbfs: round1(mic.activeDbfs),
      ...(mic.normalisedDbfs !== undefined && {
        normalisedDbfs: mic.normalisedDbfs,
      }),
      ...(mic.deviationDb !== undefined && { deviationDb: mic.deviationDb }),
      verdict: mic.verdict,
      ...(mic.outlier && { outlier: mic.outlier.advice }),
    }))
}
