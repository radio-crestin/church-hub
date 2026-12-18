import { type PlanText, text } from './planText'

/** A value the console or the person gave (a scene name, what a USB send carries as the routing reader says it), shown as it is. */
export function rawText(value: string | number): PlanText {
  return text('raw', { value })
}
