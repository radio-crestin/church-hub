import type { i18n as I18n, TFunction } from 'i18next'

import { planText } from './planText'
import type { PlanText } from '../types'

/**
 * A server's note in the person's language: its PlanText when the app knows
 * the key, else the English it came with (an older answer, a newer server).
 */
export function saidText(
  english: string,
  said: PlanText | undefined,
  t: TFunction,
  i18n: I18n,
): string {
  return said && i18n.exists(`mixing:plan.${said.key}`)
    ? planText(said, t)
    : english
}
