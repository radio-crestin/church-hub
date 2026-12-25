import { and, asc, eq, isNotNull } from 'drizzle-orm'

import { countsToTime } from './countsToTime'
import { startScheduleAutomation } from './scheduleAutomation'
import { startWindow } from './startWindow'
import { getDatabase } from '../../db'
import { schedules } from '../../db/schema'
import { createLogger } from '../../utils/logger'
import { toLiveContent } from '../live-events/toLiveContent'
import { isFollowingRemoteLive } from '../live-sync/liveShown'
import { getPresentationState } from '../presentation/presentation-state'
import type { StartOnDays } from '../schedules/types'

const logger = createLogger('schedule-automation')

const CHECK_EVERY_MS = 5_000

/**
 * The day each presentation was last started, or held back. In memory: a
 * computer turned on again within its time starts it again.
 */
const settled = new Map<number, string>()

function isDue(id: number, startOn: StartOnDays, now: Date): boolean {
  const today = startWindow(startOn, null, now)
  if (!today || now.getTime() < today.from) return false
  const window = startWindow(startOn, countsToTime(id), now)
  return !!window && now.getTime() < window.until
}

async function startDue(now = new Date()): Promise<void> {
  const rows = getDatabase()
    .select({ id: schedules.id, startOn: schedules.startOnDays })
    .from(schedules)
    .where(and(isNotNull(schedules.startOnDays), eq(schedules.isQueue, false)))
    .orderBy(asc(schedules.id))
    .all()
  const today = now.toDateString()
  for (const { id, startOn } of rows) {
    if (!startOn || settled.get(id) === today || !isDue(id, startOn, now)) {
      continue
    }
    settled.set(id, today)
    // Nothing starts over what someone put on the screens, here or on the
    // device they follow.
    if (
      isFollowingRemoteLive() ||
      toLiveContent(getPresentationState()).visible
    ) {
      logger.info(`Presentation ${id} not started: the screens are in use`)
      continue
    }
    logger.info(`Presentation ${id} started by its day and time`)
    await startScheduleAutomation(id)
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
