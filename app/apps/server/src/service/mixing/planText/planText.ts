/**
 * A text in a Host FX or routing plan, said by the app in the person's
 * language: a key in the client's `mixing` namespace under `plan.`,
 * and its params. A param that is itself a PlanText is said first; a list
 * of them is joined. No English prose goes in a plan: only console values
 * and names the person typed travel as plain strings.
 */
export interface PlanText {
  key: string
  params?: Record<string, PlanParam>
}

export type PlanParam = string | number | PlanText | PlanText[]

export function text(
  key: string,
  params?: Record<string, PlanParam>,
): PlanText {
  return params ? { key, params } : { key }
}
