import type { CaptureRecord, MeasurementSession } from '../store/types'

/** The session with the capture added, in place of an earlier one of the same speaker at the same position. */
export function addCapture(
  session: MeasurementSession,
  capture: CaptureRecord,
): MeasurementSession {
  const others = session.captures.filter(
    (c) =>
      c.speakerId !== capture.speakerId ||
      c.micPositionId !== capture.micPositionId,
  )
  return { ...session, captures: [...others, capture] }
}
