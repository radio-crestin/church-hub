import type { PlaybackTrack } from './types'

/** One gain per track for the audio process: 0 for a muted track, and for every track but the soloed ones. */
export function trackGains(tracks: PlaybackTrack[]): number[] {
  const soloing = tracks.some((t) => t.solo)
  return tracks.map((t) => (t.mute || (soloing && !t.solo) ? 0 : 1))
}
