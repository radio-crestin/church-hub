import { type PlanParam, type PlanText, text } from '../planText/planText'

/**
 * A measurement's note: in English for agents and the logs (`text`), and as
 * a PlanText the app says in the person's language (`plan.measure.<key>`).
 */
export interface Said {
  text: string
  said: PlanText
}

export function said(
  english: string,
  key: string,
  params?: Record<string, PlanParam>,
): Said {
  return { text: english, said: text(`measure.${key}`, params) }
}
