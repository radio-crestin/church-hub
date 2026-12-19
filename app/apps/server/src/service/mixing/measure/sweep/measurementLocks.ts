import { MixingConflictError } from '../../console/mixingErrors'
import { emitMixingEvent } from '../../mixingEvents'
import { refuseWhileRecording } from '../../routing/refuseWhileRecording'

/** A measurement running now, on a console (its speakers' routing) or on an audio interface alone. */
export interface RunningMeasurement {
  /** The console it routes, or "" when none is chosen. */
  consoleId: string
  roomId: string
  measurementId: string
  /** ISO time. */
  since: string
}

/** One measurement per console: a second one would undo the first's routing mid-sweep. */
const running = new Map<string, RunningMeasurement>()

/**
 * Holds the console for a measurement until `release` is called; refuses
 * while another measurement holds it, or a recording or the playback runs on
 * it (naming it: its sweeps would change the routing under them). The Rooms
 * pages hear both (`rooms`), so the Measurement tab shows it running.
 */
export function holdMeasurement(
  measurement: Omit<RunningMeasurement, 'since'>,
): () => void {
  refuseWhileRecording(measurement.consoleId)
  const other = running.get(measurement.consoleId)
  if (other) {
    throw new MixingConflictError(
      `A measurement is running (${other.measurementId} in room ${other.roomId}, since ${other.since}): wait for it to finish`,
    )
  }
  const held = { ...measurement, since: new Date().toISOString() }
  running.set(measurement.consoleId, held)
  emitMixingEvent({ type: 'rooms' })
  return () => {
    if (running.get(measurement.consoleId) === held) {
      running.delete(measurement.consoleId)
      emitMixingEvent({ type: 'rooms' })
    }
  }
}

/** The measurement running on this console, or null. */
export function runningMeasurement(
  consoleId: string,
): RunningMeasurement | null {
  return running.get(consoleId) ?? null
}

/** The measurement running in this room, or null. */
export function measurementInRoom(roomId: string): RunningMeasurement | null {
  return [...running.values()].find((m) => m.roomId === roomId) ?? null
}
