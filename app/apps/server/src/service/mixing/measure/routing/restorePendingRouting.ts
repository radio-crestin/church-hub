import { readPendingRestore } from './pending/readPendingRestore'
import { restoreMeasurementRouting } from './restoreMeasurementRouting'
import { currentSession } from '../../console/consoleConnection'
import { mixingLogger } from '../../logger'
import { getActiveConsole } from '../../tools/getActiveConsole'

/**
 * Puts back the routing a measurement left on the connected console when
 * it was interrupted (the server stopped, the console was lost): each time
 * the console connects, and before the next measurement. A value someone moved since keeps its new value. Says what
 * it did, or null when nothing was pending.
 */
export async function restorePendingRouting(): Promise<string | null> {
  const consoleId = getActiveConsole().console?.id
  if (!consoleId || !currentSession()) return null
  const pending = readPendingRestore(consoleId)
  if (!pending) return null
  const result = await restoreMeasurementRouting(pending.groupId, {
    force: false,
    userId: null,
    agent: null,
  })
  mixingLogger.info('Put back an interrupted measurement routing', {
    pending,
    restored: result.restored,
    refused: result.refused,
    failed: result.failed,
  })
  return `Put back the test routing a measurement of ${pending.speakerId} left at ${pending.at} (${result.restored} values${result.refused.length > 0 ? `; ${result.refused.length} moved since were kept` : ''}).`
}
