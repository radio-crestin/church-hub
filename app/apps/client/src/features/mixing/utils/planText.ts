import type { TFunction } from 'i18next'

import type { PlanParam, PlanText } from '../types'

/** A param said in the person's language: a PlanText first, a list of them joined. */
function said(param: PlanParam, t: TFunction): string | number {
  if (typeof param === 'string' || typeof param === 'number') return param
  if (Array.isArray(param)) return param.map((p) => said(p, t)).join('; ')
  const params = Object.fromEntries(
    Object.entries(param.params ?? {}).map(([name, value]) => [
      name,
      said(value, t),
    ]),
  )
  return t(`plan.${param.key}`, params)
}

/**
 * A text from a Host FX or routing plan (a message key under `plan.` with
 * its params) in the person's language, as a sentence: its first letter up,
 * since a strip may start it ("the aux return plays USB 17-18").
 */
export function planText(text: PlanText, t: TFunction): string {
  const line = String(said(text, t))
  return line.charAt(0).toUpperCase() + line.slice(1)
}
