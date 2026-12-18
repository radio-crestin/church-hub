import { type PlanText, text } from '../../planText/planText'
import type { SlotClaim } from '../types'

/** Who holds a claim, in words: its own holder text (a monitor's), else `Host FX slot "Vocal Plate"`. */
export function holderText(claim: SlotClaim): PlanText {
  return claim.holder ?? text('label.slot', { name: claim.name })
}
