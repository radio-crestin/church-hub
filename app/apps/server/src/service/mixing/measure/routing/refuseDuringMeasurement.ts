import { MixingConflictError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'
import { findRoom } from '../../rooms/findRoom'
import { runningMeasurement } from '../sweep/measurementLocks'

/**
 * Refuses a recording or the playback on a console while a measurement runs on it (CH-294): its sweeps change the
 * speakers' routing under a recording. The refusal names the measurement's room (409 `data.text`). A test routing an
 * interrupted measurement left behind refuses nothing: the recording or playback puts it back first
 * (putBackLeftoverRouting).
 */
export function refuseDuringMeasurement(consoleId: string): void {
  const running = runningMeasurement(consoleId)
  if (!running) return
  const room = findRoom(running.roomId)?.name ?? running.roomId
  throw new MixingConflictError(
    `A measurement in ${room} is running (${running.measurementId}): wait for it to finish first.`,
    text('busy.measurement', { room }),
  )
}
