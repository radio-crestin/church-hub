import { eq } from 'drizzle-orm'

import { openWebPage } from './openWebPages'
import type { WebPageConfig } from './types'
import { getDatabase } from '../../db'
import { scheduleItems } from '../../db/schema'
import type { PresentationState } from '../presentation/types'
import { buildScheduleSteps } from '../schedule-automation/buildScheduleSteps'
import { getScheduleById } from '../schedules/getSchedules'

/** The step last looked past, so what else changes on the screens costs nothing. */
let lookedPast: string | null = null

/** Most presentations hold no web page: those are not read on every step. */
function hasWebPageItems(): boolean {
  const first = getDatabase()
    .select({ id: scheduleItems.id })
    .from(scheduleItems)
    .where(eq(scheduleItems.itemType, 'web_page'))
    .limit(1)
    .get()
  return first !== undefined
}

/**
 * When a web page comes right after the presentation's item on the screens, it
 * loads meanwhile, for the operator alone, so that Next shows it at once.
 */
export function openNextWebPage(state: PresentationState): void {
  const { scheduleId, scheduleItemIndex } = (state.temporaryContent?.data ??
    {}) as { scheduleId?: number; scheduleItemIndex?: number }
  if (!scheduleId || scheduleItemIndex === undefined) return
  const step = `${scheduleId}:${scheduleItemIndex}`
  if (step === lookedPast) return
  lookedPast = step
  if (!hasWebPageItems()) return

  const schedule = getScheduleById(scheduleId)
  // One that goes on by itself passes its web pages by.
  if (!schedule || schedule.automation.autoplaySeconds) return
  const steps = buildScheduleSteps(schedule.items)
  const now = steps[scheduleItemIndex]?.item
  const next = steps
    .slice(scheduleItemIndex + 1)
    .find(({ item }) => item !== now)?.item
  if (next?.itemType !== 'web_page') return
  openWebPage(next.itemConfig as WebPageConfig, {
    itemId: next.id,
    scheduleId,
  })
}
