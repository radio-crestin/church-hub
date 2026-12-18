import { namedText } from '../../planText/namedText'
import { type PlanText, text } from '../../planText/planText'
import type { MixRef } from '../types'

/** The mix in a plan's words: Main L/R, or `Bus 3 "Iosif IEM"`. */
export function mixLabelText(mix: MixRef, busName?: string): PlanText {
  if (mix.kind === 'main') return text('label.mainLR')
  return namedText(text('label.bus', { n: mix.number }), busName)
}
