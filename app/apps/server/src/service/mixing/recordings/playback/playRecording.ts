import { channelNotes } from './channelNotes'
import { play } from './play'
import type { LoopRegion, PlaybackState } from './types'
import { MixingConflictError } from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'
import { getRecording } from '../getRecording'
import { trackPath } from '../recordingPaths'

export interface TrackSetting {
  index: number
  channel?: number
  mute?: boolean
  solo?: boolean
}

/**
 * Plays a recording through the console, each track into the channel that took what it recorded unless mapped. What
 * plays now stops first.
 */
export async function playRecording(
  recordingId: string,
  options: {
    tracks?: TrackSetting[]
    only?: number[]
    startMs?: number
    loop?: LoopRegion | null
    audioDevice?: string
  },
  caller: ToolCaller,
): Promise<PlaybackState> {
  const recording = getRecording(recordingId)
  if (recording.status === 'recording') {
    throw new MixingConflictError('It is still recording: stop it first.')
  }
  if (recording.status === 'importing') {
    throw new MixingConflictError(
      'It is still importing: wait for it to finish.',
    )
  }
  const chosen = recording.tracks.filter(
    (t) => !options.only || options.only.includes(t.index),
  )
  const setting = (index: number) =>
    options.tracks?.find((o) => o.index === index)
  return play(
    {
      title: recording.name,
      recordingId,
      tracks: chosen.map((t) => ({
        index: t.index,
        label: t.name,
        file: trackPath(recording, t),
        channel: setting(t.index)?.channel ?? t.channel,
        mute: setting(t.index)?.mute ?? false,
        solo: setting(t.index)?.solo ?? false,
      })),
      startMs: options.startMs,
      loop: options.loop,
      audioDevice: options.audioDevice,
      notes: channelNotes(
        chosen.filter((t) => setting(t.index)?.channel === undefined),
      ),
      sampleRate: recording.sampleRate,
      replaces: true,
    },
    caller,
  )
}
