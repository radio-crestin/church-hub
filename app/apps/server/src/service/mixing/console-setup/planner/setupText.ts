import { namedText } from '../../planText/namedText'
import { type PlanParam, type PlanText, text } from '../../planText/planText'

/** A console-setup note, said in the person's language: `plan.setup.<key>` in the client's mixing namespace. */
export function setupText(
  key: string,
  params?: Record<string, PlanParam>,
): PlanText {
  return text(`setup.${key}`, params)
}

/** A channel with the name it gets: `Ch 14 "Ana Vox"`. */
export function channelText(channel: number, name: string): PlanText {
  return namedText(text('label.ch', { n: channel }), name)
}

/** A bus with its name: `Bus 3 "Mon Vox"`. */
export function busText(bus: number, name?: string): PlanText {
  return namedText(text('label.bus', { n: bus }), name)
}
