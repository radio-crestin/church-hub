import type { LaneSettings, PlaybackTrack } from '../types'

/** Each playing track's channel, mute and solo, as it plays now. */
export function playingLanesOf(
  tracks: PlaybackTrack[],
): Record<number, LaneSettings> {
  return Object.fromEntries(
    tracks.map(({ index, channel, mute, solo }) => [
      index,
      { channel, mute, solo },
    ]),
  )
}
