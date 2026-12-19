import { holdMeasurement } from './measurementLocks'
import { newMeasurementId } from './newMeasurementId'
import { pickSpeakers } from './pickSpeakers'
import { refuseBrokenLevelCheck } from './refuseBrokenLevelCheck'
import { refuseUnknownOverrides } from './refuseUnknownOverrides'
import { requireStimulus } from './requireStimulus'
import { sweepSpeakers } from './sweepSpeakers'
import type { MeasureSpeakersInput } from './types'
import { getCaptureSetup } from '../../capture/getCaptureSetup'
import { MixingInputError } from '../../console/mixingErrors'
import { refuseDuringRingOut } from '../../ringout/run/refuseDuringRingOut'
import { requireRoom } from '../../rooms/requireRoom'
import { getActiveConsole } from '../../tools/getActiveConsole'
import type { MixWriter } from '../../tools/types'
import { refuseDuringService } from '../live/refuseDuringService'

/**
 * Measures speakers one at a time at one mic position (sweepSpeakers),
 * once the user agreed to loud sweeps and everything they need is there:
 * one measurement per console at a time (a second one would put the
 * first's routing back mid-sweep), never during a live service unless the
 * user allows it. A dry run (`simulate`) synthesises the captures from the
 * room's geometry, with no console or sound card, so it needs none of that.
 */
export async function measureSpeakers(
  input: MeasureSpeakersInput,
  writer: MixWriter,
  signal?: AbortSignal,
) {
  if (!input.simulate && !input.userAgreed) {
    throw new MixingInputError(
      'Warn the user first: sweeps will play loud through each speaker (hearing protection, nobody next to the speakers). Once they agree, pass userAgreed: true',
    )
  }
  const room = requireRoom(input.roomId)
  const setup = getCaptureSetup(input.setupId)
  if (!input.simulate) refuseBrokenLevelCheck(setup)
  const mic = room.micPositions.find((m) => m.id === input.micPositionId)
  if (!mic) {
    throw new MixingInputError(
      `No mic position "${input.micPositionId}" in ${room.name}: ${room.micPositions.map((m) => m.id).join(', ') || 'none'} (room_set_mic_position)`,
    )
  }
  const speakers = pickSpeakers(room, input.speakerIds)
  if (!input.simulate && input.simulateOverrides) {
    throw new MixingInputError(
      'simulateOverrides only shape a dry run: pass simulate too',
    )
  }
  refuseUnknownOverrides(speakers, input.simulateOverrides)
  const measurementId = input.measurementId ?? newMeasurementId(input.kind)
  const run = { input, room, mic, setup, speakers, measurementId }
  // A dry run plays nothing and touches no console: nothing to agree to or wait for.
  if (input.simulate) return sweepSpeakers(run, writer, signal)
  requireStimulus(speakers, input.stimulus)
  await refuseDuringService('Measuring plays loud sweeps', input.allowWhileLive)
  refuseDuringRingOut('A measurement')
  const release = holdMeasurement({
    consoleId: getActiveConsole().console?.id ?? '',
    roomId: room.id,
    measurementId,
  })
  try {
    return await sweepSpeakers(run, writer, signal)
  } finally {
    release()
  }
}
