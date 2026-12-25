import type { TFunction } from 'i18next'

import { weekdayName } from '~/utils/weekdayName'
import { describeTrigger } from './describeTrigger'
import type { ScheduleAutomationSettings } from '../types'

/**
 * One short phrase per automation setting that is on, in the order the
 * settings appear: what the folded automation section says it will do.
 */
export function describeAutomation(
  automation: ScheduleAutomationSettings,
  t: TFunction<'schedules'>,
  language: string,
): string[] {
  const parts: string[] = []
  if (automation.autoplaySeconds != null)
    parts.push(
      t(
        automation.autoplayByText
          ? 'automation.summary.autoplayByText'
          : 'automation.summary.autoplay',
        { seconds: automation.autoplaySeconds },
      ),
    )
  if (automation.loop) parts.push(t('automation.summary.loop'))
  if (automation.musicVolume != null)
    parts.push(
      t('automation.summary.musicVolume', { volume: automation.musicVolume }),
    )
  if (automation.startOnAppStart)
    parts.push(t('automation.summary.startOnAppStart'))
  if (automation.startOnDays)
    parts.push(
      t('automation.summary.startOnDays', {
        days: automation.startOnDays.days
          .map((day) => weekdayName(day, language, 'short'))
          .join(', '),
        time: automation.startOnDays.from,
      }),
    )
  if (automation.startTrigger)
    parts.push(
      t('automation.summary.startTrigger', {
        when: describeTrigger(automation.startTrigger, t),
      }),
    )
  if (automation.stopTrigger)
    parts.push(
      t('automation.summary.stopTrigger', {
        when: describeTrigger(automation.stopTrigger, t),
      }),
    )
  return parts
}
