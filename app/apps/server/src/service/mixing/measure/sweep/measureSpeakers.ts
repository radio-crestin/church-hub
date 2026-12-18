import { addCapture } from './addCapture'
import { measureSpeaker } from './measureSpeaker'
import { micChannelOf } from './micChannelOf'
import { newMeasurementId } from './newMeasurementId'
import { newSession } from './newSession'
import { pickSpeakers } from './pickSpeakers'
import { refuseBrokenLevelCheck } from './refuseBrokenLevelCheck'
import { requireStimulus } from './requireStimulus'
import { resolveLevel } from './resolveLevel'
import { resolveSweepDevice } from './resolveSweepDevice'
import type { MeasureSpeakersInput, SpeakerOutcome } from './types'
import { getCaptureSetup } from '../../capture/getCaptureSetup'
import { MixingInputError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import { requireRoom } from '../../rooms/requireRoom'
import type { MixWriter } from '../../tools/types'
import { outputKey } from '../outputKey'
import { measurementDir } from '../store/measurementDir'
import { readMeasurementSession } from '../store/readMeasurementSession'
import type { CaptureRecord } from '../store/types'
import { upsertMeasurementSession } from '../store/upsertMeasurementSession'

/**
 * Measures speakers one at a time at one mic position (measureSpeaker),
 * each capture saved in the measurement's session.json as it is made. A
 * speaker fed by a mix already measured in this run shares that capture:
 * they play together and can't be told apart. A speaker that fails is
 * reported and the next one measured.
 */
export async function measureSpeakers(
  input: MeasureSpeakersInput,
  writer: MixWriter,
) {
  if (!input.userAgreed) {
    throw new MixingInputError(
      'Warn the user first: sweeps will play loud through each speaker (hearing protection, nobody next to the speakers). Once they agree, pass userAgreed: true',
    )
  }
  const room = requireRoom(input.roomId)
  const setup = getCaptureSetup(input.setupId)
  refuseBrokenLevelCheck(setup)
  const mic = room.micPositions.find((m) => m.id === input.micPositionId)
  if (!mic) {
    throw new MixingInputError(
      `No mic position "${input.micPositionId}" in ${room.name}: ${room.micPositions.map((m) => m.id).join(', ') || 'none'} (room_set_mic_position)`,
    )
  }
  const speakers = pickSpeakers(room, input.speakerIds)
  requireStimulus(speakers, input.stimulus)
  const device = await resolveSweepDevice(setup)
  const level = resolveLevel(input.level, {
    maxLevelDbfs: input.maxLevelDbfs,
    targetPeakDbfs: input.targetPeakDbfs,
    durationS: input.sweep.durationS,
  })
  const measurementId = input.measurementId ?? newMeasurementId(input.kind)
  const dir = measurementDir(room.id, measurementId)
  let session =
    readMeasurementSession(room.id, measurementId) ??
    newSession(measurementId, room.id, setup, input.kind)
  const micChannel = micChannelOf(setup)
  const measuredMix = new Map<string, CaptureRecord>()
  const results: SpeakerOutcome[] = []
  for (const speaker of speakers) {
    const mix =
      speaker.output && speaker.output.kind !== 'output'
        ? outputKey(speaker.output)
        : undefined
    const same = mix ? measuredMix.get(mix) : undefined
    if (same) {
      session = addCapture(session, {
        ...same,
        speakerId: speaker.id,
        sharedWith: same.speakerId,
      })
      upsertMeasurementSession(room.id, measurementId, session)
      results.push({
        speakerId: speaker.id,
        ok: true,
        peakDbfs: same.peakDbfs,
        warnings: [],
        sharedWith: same.speakerId,
      })
      continue
    }
    try {
      const { record, playedDbfs, route } = await measureSpeaker(
        {
          roomId: room.id,
          speaker,
          micPositionId: mic.id,
          dir,
          kind: input.kind,
          stimulus: input.stimulus,
          ...(micChannel !== undefined && { micChannel }),
          muteOtherSources: input.muteOtherSources,
          rig: {
            device,
            input: setup.computer.inputChannel,
            sampleRate: setup.computer.sampleRate,
          },
          sweep: { f1: input.sweep.f1, f2: input.sweep.f2 },
          level,
        },
        writer,
      )
      session = addCapture(session, record)
      upsertMeasurementSession(room.id, measurementId, session)
      if (mix) measuredMix.set(mix, record)
      const { groupId: _, ...routing } = route
      results.push({
        speakerId: speaker.id,
        ok: true,
        peakDbfs: record.peakDbfs,
        ...(record.noiseFloorDbfs !== undefined && {
          noiseFloorDbfs: record.noiseFloorDbfs,
        }),
        playedDbfs,
        warnings: record.warnings,
        routing,
      })
    } catch (error) {
      mixingLogger.warn('measure: a speaker could not be measured', {
        speakerId: speaker.id,
        error: String(error),
      })
      results.push({
        speakerId: speaker.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }
  return {
    measurementId,
    folder: dir,
    micPositionId: mic.id,
    device,
    level,
    calibration: setup.calibration
      ? `${setup.calibration.type} calibration${setup.calibration.orientationDeg !== undefined ? ` (${setup.calibration.orientationDeg}°)` : ''}`
      : 'none: the results will be marked uncalibrated',
    results,
    positionsSoFar: [...new Set(session.captures.map((c) => c.micPositionId))],
    next: 'Measure more mic positions with the same measurementId (3-5 around the listening area help below ~300 Hz), then measure_analyze.',
  }
}
