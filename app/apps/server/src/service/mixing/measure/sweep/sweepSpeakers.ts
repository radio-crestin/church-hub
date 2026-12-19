import { addCapture } from './addCapture'
import { measureSpeaker } from './measureSpeaker'
import { micChannelOf } from './micChannelOf'
import { newSession } from './newSession'
import { predictedRt60 } from './predictedRt60'
import { resolveLevel } from './resolveLevel'
import { resolveSweepDevice } from './resolveSweepDevice'
import { sweepSilence } from './sweepSilence'
import type { MeasureSpeakersInput, SpeakerOutcome } from './types'
import type { CaptureSetup } from '../../capture/types'
import { mixingLogger } from '../../logger'
import type { MicPosition, Room, Speaker } from '../../rooms/types'
import type { MixWriter } from '../../tools/types'
import { outputKey } from '../outputKey'
import { SaidInputError } from '../saidInputError'
import { simulateSpeaker } from '../simulate/simulateSpeaker'
import { measurementDir } from '../store/measurementDir'
import { readMeasurementSession } from '../store/readMeasurementSession'
import type { CaptureRecord } from '../store/types'
import { upsertMeasurementSession } from '../store/upsertMeasurementSession'

/** The sound card a real sweep plays on: resolved for every run but a dry one. */
function requireDevice(device: string | null): string {
  if (!device) throw new Error('No sound card was resolved for the sweep')
  return device
}

/**
 * Sweeps speakers one at a time at one mic position (measureSpeaker), each
 * capture saved in the measurement's session.json as it is made, with the
 * silence after each sweep the room's reverberation needs; a dry run
 * (`simulate`) synthesises each capture from the room instead
 * (simulateSpeaker), with no console or sound card. A speaker fed by
 * a mix already measured in this run shares that capture: they play
 * together and can't be told apart. A speaker that fails is reported and
 * the next one measured; a caller that gives up (`signal`) stops the sweep
 * playing and measures no more.
 */
export async function sweepSpeakers(
  run: {
    input: MeasureSpeakersInput
    room: Room
    mic: MicPosition
    setup: CaptureSetup
    speakers: Speaker[]
    measurementId: string
  },
  writer: MixWriter,
  signal: AbortSignal | undefined,
) {
  const { input, room, mic, setup, speakers, measurementId } = run
  const simulate = input.simulate
  const device = simulate ? null : await resolveSweepDevice(setup)
  const roomRt60 = await predictedRt60(room)
  const silenceS = sweepSilence(roomRt60)
  const level = resolveLevel(input.level, {
    maxLevelDbfs: input.maxLevelDbfs,
    targetPeakDbfs: input.targetPeakDbfs,
    durationS: input.sweep.durationS,
    repeats: input.repeats,
  })
  const dir = measurementDir(room.id, measurementId)
  let session =
    readMeasurementSession(room.id, measurementId) ??
    newSession(measurementId, room.id, setup, input.kind)
  const micChannel = micChannelOf(setup)
  const measuredMix = new Map<string, CaptureRecord>()
  const results: SpeakerOutcome[] = []
  for (const speaker of speakers) {
    signal?.throwIfAborted()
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
        warningTexts: [],
        sharedWith: same.speakerId,
      })
      continue
    }
    try {
      if (simulate) {
        const { record, simulation } = simulateSpeaker({
          room,
          speaker,
          mic,
          dir,
          sampleRate: setup.computer.sampleRate,
          silenceS,
          roomRt60,
          repeats: level.repeats,
          overrides: { ...simulate, ...input.simulateOverrides?.[speaker.id] },
        })
        session = addCapture(session, record)
        upsertMeasurementSession(room.id, measurementId, session)
        if (mix) measuredMix.set(mix, record)
        results.push({
          speakerId: speaker.id,
          ok: true,
          peakDbfs: record.peakDbfs,
          warnings: [],
          warningTexts: [],
          simulation,
        })
        continue
      }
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
            device: requireDevice(device),
            input: setup.computer.inputChannel,
            sampleRate: setup.computer.sampleRate,
            silenceS,
            ...(signal && { signal }),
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
        warningTexts: record.warningTexts ?? [],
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
        ...(error instanceof SaidInputError && { errorText: error.said }),
      })
    }
  }
  return {
    measurementId,
    folder: dir,
    micPositionId: mic.id,
    ...(device && { device }),
    simulated: Boolean(simulate),
    level,
    silenceS,
    calibration: setup.calibration
      ? `${setup.calibration.type} calibration${setup.calibration.orientationDeg !== undefined ? ` (${setup.calibration.orientationDeg}°)` : ''}`
      : 'none: the results will be marked uncalibrated',
    results,
    positionsSoFar: [...new Set(session.captures.map((c) => c.micPositionId))],
    next: 'Measure more mic positions with the same measurementId (3-5 around the listening area help below ~300 Hz), then measure_analyze.',
  }
}
