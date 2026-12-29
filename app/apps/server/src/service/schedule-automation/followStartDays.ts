import { and, asc, eq, isNotNull } from 'drizzle-orm'

import { countsToTime } from './countsToTime'
import { recordPresentationRun } from './recordPresentationRun'
import { startScheduleAutomation } from './scheduleAutomation'
import { startWindow } from './startWindow'
import { getDatabase } from '../../db'
import { schedules } from '../../db/schema'
import { createLogger } from '../../utils/logger'
import { mayRun } from '../automations/gate/mayRun'
import { presentationKey } from '../automations/providers/presentationKey'
import { readInterruptedState } from '../interrupted-slide'
import { toLiveContent } from '../live-events/toLiveContent'
import { getPresentationState } from '../presentation/presentation-state'
import type { StartOnDays } from '../schedules/types'

const logger = createLogger('schedule-automation')

const CHECK_EVERY_MS = 5_000

/**
 * The day each presentation was last started, or held back. In memory: a
 * computer turned on again within its time starts it, unless it stopped with a
 * slide up.
 */
const settled = new Map<number, string>()

async function startDue(now = new Date()): Promise<void> {
  const rows = getDatabase()
    .select({ id: schedules.id, startOn: schedules.startOnDays })
    .from(schedules)
    .where(and(isNotNull(schedules.startOnDays), eq(schedules.isQueue, false)))
    .orderBy(asc(schedules.id))
    .all()
  const today = now.toDateString()
  for (const { id, startOn } of rows) {
    if (!startOn || settled.get(id) === today) continue
    const window = startWindow(startOn, countsToTime(id), now)
    if (!window || now.getTime() < window.from) continue
    // Once it is over it stays over for today: a later time set for its
    // countdown does not start it under the hands of who sets it.
    settled.set(id, today)
    if (now.getTime() >= window.until) continue
    // Off or paused at its time, it is over for today: turning it on again starts nothing at once.
    if (!mayRun('presentations', presentationKey('days', id))) continue
    // After a crash the operator goes on from where they choose.
    if (readInterruptedState()) {
      logger.info(
        `Presentation ${id} not started: a crash interrupted a service`,
      )
      continue
    }
    // Nothing starts over what someone put on the screens, from any device.
    if (toLiveContent(getPresentationState()).visible) {
      logger.info(`Presentation ${id} not started: the screens are in use`)
      continue
    }
    logger.info(`Presentation ${id} started by its day and time`)
    await startScheduleAutomation(id)
    recordPresentationRun('days', id, { kind: 'time' })
  }
}

/**
 * Its days or its time were just changed: from the next time they come round
 * it starts by itself, never at once under the hands of who is setting it.
 */
export function startDaysChanged(
  id: number,
  startOn: StartOnDays | null,
  now = new Date(),
): void {
  const window = startOn && startWindow(startOn, null, now)
  if (window && now.getTime() >= window.from) {
    settled.set(id, now.toDateString())
  } else {
    settled.delete(id)
  }
}

/**
 * Starts the presentations whose day and time have come, now (the computer
 * was turned on late) and while the app runs; returns its stop.
 */
export function followStartDays(): () => void {
  const check = () => {
    startDue().catch((error) => {
      logger.error(`Could not start a presentation by its day: ${error}`)
    })
  }
  check()
  const timer = setInterval(check, CHECK_EVERY_MS)
  timer.unref()
  return () => clearInterval(timer)
}
