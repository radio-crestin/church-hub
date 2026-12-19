import { captureFromRecording } from './captureFromRecording'
import { captureFromUsb } from './captureFromUsb'
import { rememberCapture } from './captures'
import { newCaptureId } from './newCaptureId'
import { pickSends, type SendChoice } from './pickSends'
import { pruneCaptures } from './pruneCaptures'
import type { Capture } from './types'
import { usbSends } from './usbSends'
import { MixingConflictError } from '../console/mixingErrors'
import { mixingLogger } from '../logger'
import { currentConsole } from '../recordings/currentConsole'
import { activeRecordings } from '../recordings/recorder/activeRecordings'
import { channelNamesNow } from '../recordings/recorder/channelNamesNow'
import { pickAudioDevice } from '../recordings/recorder/pickAudioDevice'
import { readRouting } from '../routing/readRouting'

export interface CaptureInput extends SendChoice {
  seconds: number
  audioDevice?: string
}

/**
 * Audio of the connected console's channels for the mix analysis, without changing anything on it: while a recording
 * runs, a window of its own files (no second capture; sends it doesn't record are left out, said in `missing`);
 * otherwise a short capture of the USB sends as they are routed now. Nothing runs before or after it.
 */
export async function captureAudio(
  input: CaptureInput,
  signal?: AbortSignal,
): Promise<Capture> {
  const { session, key } = currentConsole()
  const recording = [...activeRecordings.values()].find(
    (r) => r.consoleKey === key,
  )
  const card = recording
    ? null
    : await pickAudioDevice(
        session.address.kind,
        key,
        'input',
        input.audioDevice,
      )
  const snapshot = await readRouting(session)
  // a recording records every send its card carries: its tracks say which
  const count = card?.channels ?? (snapshot.kind === 'xair' ? 18 : 32)
  const { picked, missing } = pickSends(
    usbSends(snapshot, count, channelNamesNow()),
    input,
  )
  const id = newCaptureId()
  const taken = recording
    ? await captureFromRecording(recording.id, picked, input.seconds, signal)
    : card && picked.length
      ? await captureFromUsb(id, card, picked, input.seconds, signal)
      : null
  if (!taken || taken.tracks.length === 0) {
    throw new MixingConflictError(
      `Nothing to capture: ${missing.join(' ') || 'no USB send carries a channel or the main mix now (usb_routing_get).'}`,
    )
  }
  if (recording) {
    const recorded = new Set(taken.tracks.map((t) => t.usb))
    for (const send of picked.filter((s) => !recorded.has(s.usb))) {
      missing.push(
        `${send.label} is on USB ${send.usb}, which the running recording doesn't record: left out (the analysis reads the recording's own files rather than capturing beside it).`,
      )
    }
  }
  const capture: Capture = {
    id,
    consoleKey: key,
    missing,
    createdAt: new Date().toISOString(),
    ...taken,
  }
  rememberCapture(capture)
  pruneCaptures()
  mixingLogger.info('Mix analysis capture', {
    id,
    source: capture.source,
    tracks: capture.tracks.length,
    seconds: capture.durationS,
  })
  return capture
}
