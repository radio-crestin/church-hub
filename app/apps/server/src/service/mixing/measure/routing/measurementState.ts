import { readPendingRestore } from './pending/readPendingRestore'
import { getActiveConsole } from '../../tools/getActiveConsole'
import { runningMeasurement } from '../sweep/measurementLocks'

/**
 * The chosen console's measurement now: the one running, and the test
 * routing an interrupted one left to put back (put back at the next connect
 * or measurement; still here when the console refused a value).
 */
export function measurementState() {
  const consoleId = getActiveConsole().console?.id
  const running = runningMeasurement(consoleId ?? '')
  return {
    running,
    leftRouting: consoleId && !running ? readPendingRestore(consoleId) : null,
  }
}
