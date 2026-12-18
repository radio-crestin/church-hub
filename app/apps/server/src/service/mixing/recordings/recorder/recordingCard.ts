import { pickAudioDevice } from './pickAudioDevice'
import {
  MixingConflictError,
  MixingInputError,
} from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import type { PlanText } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { getConsoleAudioDevice } from '../consoleAudioDevices'
import { currentConsole } from '../currentConsole'

export interface RecordingCard {
  id: string
  name: string
  /** How many tracks a recording takes from it. */
  channels: number
  /** null: the card's own rate, known once it opens. */
  sampleRate: number | null
  /** Chosen with osc_set_audio_device, rather than found (the console's USB interface). */
  saved: boolean
  /** Why it carries fewer channels than the console sends, when it does. */
  why?: PlanText
}

/**
 * The sound card the connected console's next recording uses, or why there is none (no USB interface found, the
 * saved card unplugged): what the Record panel shows before anything starts.
 */
export async function recordingCard(): Promise<
  | { audioDevice: RecordingCard }
  | { audioDevice: null; audioDeviceProblem: PlanText }
> {
  const { session, key } = currentConsole()
  try {
    const picked = await pickAudioDevice(session.address.kind, key, 'input')
    return {
      audioDevice: {
        id: picked.device.id,
        name: picked.device.name,
        channels: picked.channels,
        sampleRate: picked.sampleRate ?? picked.device.defaultSampleRate,
        saved: getConsoleAudioDevice(key)?.id === picked.device.id,
        ...(picked.why && { why: picked.why }),
      },
    }
  } catch (error) {
    if (
      !(error instanceof MixingConflictError) &&
      !(error instanceof MixingInputError)
    ) {
      throw error
    }
    mixingLogger.debug('No sound card to record from', {
      key,
      error: error.message,
    })
    const said = error instanceof MixingConflictError ? error.text : undefined
    return {
      audioDevice: null,
      audioDeviceProblem: said ?? rawText(error.message),
    }
  }
}
