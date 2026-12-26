import type { ListenWant } from './types'
import type { CaptureTrack, TapPoint } from '../types'

const AT: Record<TapPoint, string> = {
  socket: 'as it comes in, before any processing',
  input: 'after the low cut, before the EQ and compressor',
  'pre-eq': 'before its EQ',
  'post-eq': 'after its EQ',
  'pre-fader': 'after its processing, before the fader',
  'post-fader': 'after its fader',
  mix: 'as it leaves the mixer',
  unknown: 'at a point the mixer does not say',
}

/** What a track is, in plain words, for the agent to say: `Ch 5 "Bass" on its own, after its processing…`. */
export function listeningTo(
  track: CaptureTrack,
  want?: Pick<ListenWant, 'goesTo'>,
): string {
  if (want?.goesTo)
    return `What ${want.goesTo} gets: ${track.label}, ${AT[track.point]}`
  return track.point === 'mix'
    ? `${track.label}, ${AT.mix}`
    : `${track.label} on its own, ${AT[track.point]}`
}
