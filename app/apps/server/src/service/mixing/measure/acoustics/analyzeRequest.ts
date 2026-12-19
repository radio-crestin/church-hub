import { resolve } from 'node:path'

import { roomForAcoustics } from './roomForAcoustics'
import type { AnalyzeOptions } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import type { Room } from '../../rooms/types'
import type { CaptureRecord, MeasurementSession } from '../store/types'

/** Where the capture's impulse response comes from: its own file, or its recording deconvolved with the sweep. */
function irSource(c: CaptureRecord, dir: string) {
  if (c.ir) return { irPath: resolve(dir, c.ir) }
  if (c.recording) {
    return { recordingPath: resolve(dir, c.recording), sweep: c.sweep }
  }
  throw new MixingInputError(
    `The capture of ${c.speakerId} at ${c.micPositionId} has no recording or impulse response: measure it again.`,
  )
}

/**
 * acoustics.analyze's request for a measurement: the room with only the
 * speakers and mic positions measured, every capture's impulse response
 * (its `ir`, or its `recording` with the sweep that played, deconvolved
 * there; paths relative to the measurement folder or absolute) with what
 * was recorded about it, and `outDir`, where the results.json is written.
 */
export function analyzeRequest(
  room: Room,
  session: MeasurementSession,
  dir: string,
  options: AnalyzeOptions,
) {
  const speakers = new Set(session.captures.map((c) => c.speakerId))
  const positions = new Set(session.captures.map((c) => c.micPositionId))
  return {
    room: roomForAcoustics(
      room,
      (s) => speakers.has(s.id),
      (m) => positions.has(m.id),
    ),
    micCalibrationFile: session.calibrationFile ?? null,
    micCalibration: session.calibration ?? null,
    captures: session.captures.map((c) => ({
      speakerId: c.speakerId,
      micPositionId: c.micPositionId,
      ...irSource(c, dir),
      sampleRate: c.sampleRate,
      arrivalMs: c.arrivalMs,
      synchronized: c.synchronized,
      ...(c.chain && { chain: c.chain }),
      // The route's pan law: levels are matched as the speakers play in a service, not as the sweep reached them.
      ...(c.routing?.panLawDb && { levelOffsetDb: c.routing.panLawDb }),
      // How deep a dip each band can show: deeper ones are left out of the analysis.
      ...(c.irSnrDb && { irSnrDb: c.irSnrDb }),
    })),
    options: { ...options, minFreq: 20, maxFreq: 20_000 },
    outDir: dir,
  }
}
