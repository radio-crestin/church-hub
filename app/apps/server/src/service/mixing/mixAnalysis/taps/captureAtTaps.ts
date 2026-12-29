import { applyTaps } from './applyTaps'
import { restoreTaps } from './restoreTaps'
import { aiSetTooSoon } from '../../changes/guard/automationWrites'
import {
  MixingConflictError,
  MixingInputError,
} from '../../console/mixingErrors'
import { mixerFamily } from '../../family/mixerFamily'
import { activeConsoleId } from '../../hostfx/slots/activeConsoleId'
import { englishText } from '../../planText/englishText'
import { text } from '../../planText/planText'
import { currentConsole } from '../../recordings/currentConsole'
import { pickAudioDevice } from '../../recordings/recorder/pickAudioDevice'
import { routingHolders } from '../../routing/routingHolders'
import type { MixWriter } from '../../tools/types'
import { captureFromUsb } from '../captureFromUsb'
import type { Capture, TapAt } from '../types'

export interface TapCaptureInput {
  channels?: number[]
  main?: boolean
  at: TapAt
  seconds: number
  audioDevice?: string
}

/**
 * The channels taken at a tap point on an X32: the routing set for the capture (applyTaps), the USB sends recorded
 * for `seconds` (captureFromUsb), then the routing put back, whatever happened in between. Refused while a recording
 * runs on the console (it would change what the recording records: a capture without `at` reads its files), on an
 * X Air (its USB sends each have their own tap already) and for the main mix (a mix has no tap point).
 */
export async function captureAtTaps(
  id: string,
  input: TapCaptureInput,
  writer: MixWriter,
  signal?: AbortSignal,
): Promise<Omit<Capture, 'id' | 'consoleKey' | 'missing' | 'createdAt'>> {
  const { session, key } = currentConsole()
  const family = mixerFamily(session.address.kind)
  if (family === 'wing') {
    throw new MixingInputError(
      'A WING brings a channel before or after its fader with audio_listen {channel, point}: capture without `at`.',
    )
  }
  if (family === 'xair') {
    throw new MixingInputError(
      "An X Air takes each USB send at its own tap: capture without `at` and each track says its point (usb_routing_get shows the taps; changing one is the operator's).",
    )
  }
  const channels = [...new Set(input.channels ?? [])]
  if (channels.length === 0 || input.main) {
    throw new MixingInputError(
      '`at` takes channels (1-32), not the main mix: name the channels, and capture the main without `at`.',
    )
  }
  const held = routingHolders.get(key)
  if (held?.kind === 'recording') {
    throw new MixingConflictError(
      `"${held.name}" is recording: a capture at a tap point would change what it records. Capture without \`at\` (it reads the recording's own files), or after the recording.`,
      text('busy.recordingTaps', { name: held.name }),
    )
  }
  if (writer.source === 'ai' && aiSetTooSoon()) {
    throw new MixingConflictError(
      'Your last change set was under 10 s ago, and setting the taps is one: capture at a tap point in a few seconds.',
    )
  }
  const card = await pickAudioDevice(
    session.address.kind,
    key,
    'input',
    input.audioDevice,
  )
  const consoleId = activeConsoleId()
  const taps = await applyTaps(consoleId, channels, input.at, writer)
  let taken: Awaited<ReturnType<typeof captureFromUsb>>
  let restored: Awaited<ReturnType<typeof restoreTaps>>
  try {
    taken = await captureFromUsb(id, card, taps.sends, input.seconds, signal)
  } finally {
    restored = await restoreTaps(consoleId, writer)
  }
  const left = restored.restored.filter((r) => !r.verified)
  return {
    ...taken,
    warnings: [
      ...taps.warnings.map(englishText),
      ...(left.length
        ? [
            `The capture's routing didn't all go back: ${left.map((r) => `${r.address} (${r.error})`).join(', ')}. usb_routing_restore puts it back.`,
          ]
        : []),
    ],
  }
}
