import { setTimeout as sleep } from 'node:timers/promises'

import type { Capture, UsbSend } from './types'
import { MixingConflictError } from '../console/mixingErrors'
import { getRecording } from '../recordings/getRecording'
import { activeRecordings } from '../recordings/recorder/activeRecordings'
import { trackPath } from '../recordings/recordingPaths'

/** How long past `seconds` it waits for a recording that is late to start or to count its frames. */
const SLACK_S = 10

/**
 * A window of the running recording, from its own files: nothing more is captured and nothing of its routing is
 * touched (the live-service rule). The last `seconds` of it; when it holds less yet, it waits for the rest (at
 * most `SLACK_S` longer), then takes what it holds.
 */
export async function captureFromRecording(
  recordingId: string,
  sends: UsbSend[],
  seconds: number,
  signal?: AbortSignal,
): Promise<
  Omit<Capture, 'id' | 'consoleKey' | 'missing' | 'createdAt' | 'warnings'>
> {
  const active = activeRecordings.get(recordingId)
  if (!active) {
    throw new MixingConflictError(`The recording ${recordingId} has ended.`)
  }
  const heldS = () => active.frames / active.sampleRate
  // The recording may still be starting, or count late on a busy machine: wait until it really holds `seconds`.
  const deadline = Date.now() + (seconds + SLACK_S) * 1000
  while (heldS() < seconds && Date.now() < deadline) {
    if (!activeRecordings.has(recordingId)) break
    await sleep(Math.max(100, (seconds - heldS()) * 1000), undefined, {
      signal,
    })
  }
  const recording = getRecording(recordingId)
  const tracks = sends.flatMap((send) => {
    const track = recording.tracks.find((t) => t.index === send.usb)
    return track ? [{ ...send, path: trackPath(recording, track) }] : []
  })
  const endS = heldS()
  const durationS = Math.min(seconds, endS)
  return {
    source: 'recording',
    recordingId,
    sampleRate: active.sampleRate,
    startS: Math.max(0, endS - durationS),
    durationS,
    tracks: tracks.map((track, i) => ({ ...track, track: i + 1 })),
  }
}
