import { currentSession } from '../../console/consoleConnection'
import { type PlanText, text } from '../../planText/planText'
import { getActiveConsole } from '../../tools/getActiveConsole'
import type { ConsoleKind } from '../../types'
import type { Recording } from '../types'

/**
 * The connected console's kind when it is the one the recording was made on, else why not: what the tracks show can
 * only be set on the console whose channels they came from.
 */
export function recordedHere(
  recording: Recording,
): { kind: ConsoleKind } | { notHere: PlanText } {
  const session = currentSession()
  if (!session) {
    return {
      notHere: text('align.notConnected', { console: recording.device.name }),
    }
  }
  const active = getActiveConsole().console
  if (
    recording.device.consoleId === null ||
    recording.device.consoleId !== active?.id
  ) {
    return {
      notHere: text('align.otherConsole', { console: recording.device.name }),
    }
  }
  return { kind: session.address.kind }
}
