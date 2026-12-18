import { basename } from 'node:path'

import { signalFile } from './signalFile'
import { stopSignalAfter } from './stopSignalAfter'
import type { ToolCaller } from '../../mcp/types'
import { refuseDuringService } from '../../measure/live/refuseDuringService'
import { fileAsTrack } from '../../recordings/playback/fileAsTrack'
import { playTrackInto } from '../../recordings/playback/playTrackInto'
import type { PlaybackState } from '../../recordings/playback/types'
import { describeSignal } from '../testSignal/describeSignal'
import { SIGNAL_DEFAULTS, type SignalSpec } from '../testSignal/signalKinds'

/** The loudest a test signal may peak: the faders and sends decide the rest. */
export const SIGNAL_MAX_PEAK_DBFS = -6
/** The longest a test signal sounds before it stops by itself. */
export const SIGNAL_MAX_SECONDS = 120

/**
 * Plays a test signal, or an audio file, into console channels through their USB returns (switched back on stop, as
 * any playback), until stopped or `stopAfterSeconds`. Refused while a service is live: it would be heard in the room
 * and on the stream or recording.
 */
export async function playSignal(
  input: {
    source: { signal: SignalSpec } | { file: string }
    channels: number[]
    loop: boolean
    stopAfterSeconds: number
    audioDevice?: string
  },
  caller: ToolCaller,
): Promise<PlaybackState & { signal: string; stopsAt: string }> {
  await refuseDuringService('A test signal', null)
  const sampleRate = SIGNAL_DEFAULTS.sampleRate
  const track = await trackOf(input.source, sampleRate)
  const state = await playTrackInto(
    { ...track, sampleRate },
    input.channels,
    { loop: input.loop, audioDevice: input.audioDevice },
    caller,
  )
  const ms = Math.min(input.stopAfterSeconds, SIGNAL_MAX_SECONDS) * 1000
  stopSignalAfter(state.id, ms)
  return {
    ...state,
    signal: track.title,
    stopsAt: new Date(Date.now() + ms).toISOString(),
  }
}

async function trackOf(
  source: { signal: SignalSpec } | { file: string },
  sampleRate: number,
): Promise<{ file: string; title: string }> {
  if ('file' in source) {
    return {
      file: await fileAsTrack(source.file, sampleRate),
      title: basename(source.file),
    }
  }
  const spec: SignalSpec = {
    ...source.signal,
    peakDbfs: Math.min(
      source.signal.peakDbfs ?? SIGNAL_MAX_PEAK_DBFS,
      SIGNAL_MAX_PEAK_DBFS,
    ),
  }
  return { file: signalFile(spec, sampleRate), title: describeSignal(spec) }
}
