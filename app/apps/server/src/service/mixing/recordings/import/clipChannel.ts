import type { ImportOutput, ParsedSession } from './types'

/** The file channel an output takes from a clip. */
export function clipChannel(
  output: ImportOutput,
  session: ParsedSession,
  clipChannels?: number[],
): number {
  const track = session.tracks[output.track]
  if (track?.sourceChannel !== undefined) return track.sourceChannel
  const side = output.side ?? 0
  return clipChannels
    ? (clipChannels[Math.min(side, clipChannels.length - 1)] ?? side)
    : side
}
