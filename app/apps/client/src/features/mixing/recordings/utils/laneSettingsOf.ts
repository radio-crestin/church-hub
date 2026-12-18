import type { LaneSettings, RecordingTrack } from '../types'

/** Each track's playback choice as it starts: its own channel, neither muted nor soloed. */
export function laneSettingsOf(
  tracks: RecordingTrack[],
): Record<number, LaneSettings> {
  return Object.fromEntries(
    tracks.map((track) => [
      track.index,
      { channel: track.channel, mute: false, solo: false },
    ]),
  )
}
