import type { TFunction } from 'i18next'

import { formatClock } from '~/features/mixing/utils/formatClock'
import { dayOf } from './dayOf'

/** When an automation last did something, within a line: "today, 10:34". */
export function runMoment(at: number, language: string, t: TFunction): string {
  const time = formatClock(at, language)
  const { recent, date } = dayOf(at, language)
  return recent
    ? t(`automations:when.${recent}`, { time })
    : t('automations:when.day', { day: date, time })
}
