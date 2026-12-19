import type { NumberInputUi } from '../types'

/** A number as its answer: the value with its unit ("6 dB"). */
export function numberAnswer(ui: NumberInputUi, value: number): string {
  return ui.unit ? `${value} ${ui.unit}` : String(value)
}
