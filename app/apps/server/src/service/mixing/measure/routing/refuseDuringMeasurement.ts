import { readPendingRestore } from './pending/readPendingRestore'
import { MixingConflictError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'
import { findRoom } from '../../rooms/findRoom'
import { runningMeasurement } from '../sweep/measurementLocks'

const roomName = (roomId: string) => findRoom(roomId)?.name ?? roomId

/**
 * Refuses a recording or the playback on a console while a measurement holds it (CH-294): one runs (its sweeps change
 * the speakers' routing under a recording), or its test routing is still on the console (only the speaker under test
 * plays, until it is put back). The refusal names the measurement's room (409 `data.text`).
 */
export function refuseDuringMeasurement(consoleId: string): void {
  const running = runningMeasurement(consoleId)
  if (running) {
    const room = roomName(running.roomId)
    throw new MixingConflictError(
      `A measurement in ${room} is running (${running.measurementId}): wait for it to finish first.`,
      text('busy.measurement', { room }),
    )
  }
  const left = readPendingRestore(consoleId)
  if (left) {
    const room = roomName(left.roomId)
    throw new MixingConflictError(
      `A measurement in ${room} still has its test routing on the console (speaker ${left.speakerId}): wait until it is put back first.`,
      text('busy.measurementRouting', { room }),
    )
  }
}
