import type { PlanText } from '../../planText/planText'
import type { RestoreValue } from '../types'

/**
 * Another holder of console values (a saved slot, a monitor) that a removed
 * slot hands its values to when it still needs them: they stay, and the heir
 * puts them back when it goes.
 */
export interface RestoreHeir {
  /** Who, in words: `Host FX slot "Vocal Plate"`, a monitor. */
  holder: PlanText
  requires: Record<string, string | number>
  restore: RestoreValue[]
  /** Keeps the heir's restore list with the handed-over values. */
  save(restore: RestoreValue[]): void
}
