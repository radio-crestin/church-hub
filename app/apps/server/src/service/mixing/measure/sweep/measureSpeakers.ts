import { holdMeasurement } from './measurementLocks'
import { newMeasurementId } from './newMeasurementId'
import { pickSpeakers } from './pickSpeakers'
import { refuseBrokenLevelCheck } from './refuseBrokenLevelCheck'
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
 * user allows it.
 */
export async function measureSpeakers(
  input: MeasureSpeakersInput,
  writer: MixWriter,
  signal?: AbortSignal,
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
  await refuseDuringService('Measuring plays loud sweeps', input.allowWhileLive)
  refuseDuringRingOut('A measurement')
  const measurementId = input.measurementId ?? newMeasurementId(input.kind)
  const release = holdMeasurement({
    consoleId: getActiveConsole().console?.id ?? '',
    roomId: room.id,
    measurementId,
  })
  try {
    return await sweepSpeakers(
      { input, room, mic, setup, speakers, measurementId },
      writer,
      signal,
    )
  } finally {
    release()
  }
}
