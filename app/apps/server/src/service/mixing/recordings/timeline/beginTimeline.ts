import { endTimeline } from './endTimeline'
import { runningTimelines } from './runningTimelines'
import { type PositionMs, TimelineCapture } from './TimelineCapture'
import { connectedSession } from '../../console/consoleConnection'
import { mixerFamily } from '../../family/mixerFamily'
import { mixingLogger } from '../../logger'

/**
 * Starts a recording's mixer timeline: listens to every console change, reads the whole console once (its state at
 * 0 ms), then stores each change at `positionMs` of its moment (null: paused or before audio, filed where it resumes).
 * When the console can't be read, the recording goes on without a timeline (logged).
 */
export async function beginTimeline(
  recordingId: string,
  positionMs: PositionMs,
): Promise<void> {
  void endTimeline(recordingId)
  const session = connectedSession()
  const capture = new TimelineCapture(
    recordingId,
    positionMs,
    mixerFamily(session.address.kind),
  )
  runningTimelines.set(recordingId, capture)
  try {
    await capture.load(session.driver)
  } catch (error) {
    mixingLogger.warn('The mixer timeline could not read the console', {
      recordingId,
      error: String(error),
    })
    capture.end()
    runningTimelines.delete(recordingId)
  }
}
