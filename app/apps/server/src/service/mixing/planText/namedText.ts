import { type PlanText, text } from './planText'

/** A strip with the name the person gave it (`Ch 14 "Vox"`); just the strip when unnamed. */
export function namedText(what: PlanText, name: unknown): PlanText {
  return typeof name === 'string' && name.trim() !== ''
    ? text('label.named', { what, name })
    : what
}
