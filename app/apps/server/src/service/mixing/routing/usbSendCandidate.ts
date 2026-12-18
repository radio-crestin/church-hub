/** 1 already carries it, 2 free and silent, 3 free with a signal (or level unknown), 4 in use: only when named. */
export type PickRank = 1 | 2 | 3 | 4

import type { PlanText } from '../planText/planText'

/** One X Air USB send as the picker ranks it, for the person to choose from. */
export interface UsbSendCandidate {
  usb: number
  /** "In 14 → Ch 11 'Vox'", "Main L" */
  carries: string
  rank: PickRank
  why: PlanText[]
  /** The named or linked channels whose USB track a recording loses on it. */
  loses: PlanText[]
}
