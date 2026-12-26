import { eq } from 'drizzle-orm'

import { readInterruptedState } from './interruptedRow'
import type { InterruptedSlide } from './types'
import { getDatabase } from '../../db'
import { schedules } from '../../db/schema'

/** The slide offered back to the operator, or null when none waits. */
export function getInterruptedSlide(): InterruptedSlide | null {
  const state = readInterruptedState()
  if (!state) return null
  const content = state.temporaryContent
  const scheduleId =
    'scheduleId' in content.data ? content.data.scheduleId : undefined
  const schedule = scheduleId
    ? getDatabase()
        .select({ id: schedules.id, title: schedules.title })
        .from(schedules)
        .where(eq(schedules.id, scheduleId))
        .get()
    : undefined
  return { shownAt: state.updatedAt, content, schedule: schedule ?? null }
}
