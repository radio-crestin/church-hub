import { eq } from 'drizzle-orm'

import { recordPresentationRun } from './recordPresentationRun'
import { startScheduleAutomation } from './scheduleAutomation'
import { getDatabase } from '../../db'
import { schedules } from '../../db/schema'
import { createLogger } from '../../utils/logger'
import { mayRun } from '../automations/gate/mayRun'
import { presentationKey } from '../automations/providers/presentationKey'
import { isInterruptedSlideWaiting } from '../interrupted-slide'

const logger = createLogger('schedule-automation')

/**
 * Starts the presentation marked "start when Church Hub starts", if there is
 * one. Called once the server is ready. After a stop in the middle of a
 * service the slide that was up is offered instead, whichever presentation it
 * came from: starting would take the operator's place (service/interrupted-slide).
 */
export async function startAppStartSchedule(): Promise<void> {
  const row = getDatabase()
    .select({ id: schedules.id })
    .from(schedules)
    .where(eq(schedules.startOnAppStart, true))
    .get()
  if (!row) return
  if (!mayRun('presentations', presentationKey('appStart', row.id))) return
  if (isInterruptedSlideWaiting()) {
    logger.info(`Presentation ${row.id} not started: a slide waits to go back`)
    return
  }

  logger.info(`Starting presentation ${row.id} with the app`)
  try {
    await startScheduleAutomation(row.id)
    recordPresentationRun('appStart', row.id, { kind: 'appStarted' })
  } catch (error) {
    logger.error(`Could not start presentation ${row.id}: ${error}`)
  }
}
