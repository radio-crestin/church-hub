import { eq } from 'drizzle-orm'

import { startScheduleAutomation } from './scheduleAutomation'
import { getDatabase } from '../../db'
import { schedules } from '../../db/schema'
import { createLogger } from '../../utils/logger'
import { getInterruptedSlide } from '../interrupted-slide'

const logger = createLogger('schedule-automation')

/**
 * Starts the presentation marked "start when Church Hub starts", if there is
 * one. Called once the server is ready. A service that a crash interrupted
 * goes on instead (service/interrupted-slide), unless this presentation is
 * the one that was running, as on a screen that plays it all day.
 */
export async function startAppStartSchedule(): Promise<void> {
  const row = getDatabase()
    .select({ id: schedules.id })
    .from(schedules)
    .where(eq(schedules.startOnAppStart, true))
    .get()
  if (!row) return
  const interrupted = getInterruptedSlide()
  if (interrupted && interrupted.schedule?.id !== row.id) {
    logger.info(`Presentation ${row.id} not started: a slide waits to go back`)
    return
  }

  logger.info(`Starting presentation ${row.id} with the app`)
  try {
    await startScheduleAutomation(row.id)
  } catch (error) {
    logger.error(`Could not start presentation ${row.id}: ${error}`)
  }
}
