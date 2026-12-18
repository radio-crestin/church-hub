import type { AudioInfo, ImportOutput, ParsedSession } from './types'

const near = (a: number, b: number, tolerance: number) =>
  Math.abs(a - b) <= tolerance
/** How much of a file may run past its clip's end for the file to be used in place. */
const IN_PLACE_TAIL_S = 0.5

/** The file an output can play where it is: one clip, the whole of a mono PCM WAV, from the start, untouched. */
export function inPlaceFile(
  output: ImportOutput,
  session: ParsedSession,
  infos: Map<string, AudioInfo>,
  startAt: number,
): string | null {
  const track = session.tracks[output.track]
  if (!track || output.side !== undefined || track.sourceChannel !== undefined)
    return null
  const clips = track.clips.filter((c) => c.file && !c.muted)
  const [c] = clips
  if (clips.length !== 1 || !c?.file) return null
  const info = infos.get(c.file)
  if (!info || !info.plainPcm || info.channels !== 1) return null
  const sample = 1 / info.sampleRate
  const fileLength = info.frames / info.sampleRate
  const untouched =
    c.rate === 1 && c.gainDb === 0 && c.fadeIn === 0 && c.fadeOut === 0
  // Waveform ends a take's clip a moment before its file (5-250 ms): played whole, the file runs that much past
  // the edit, which beats copying every track of a service.
  const whole =
    near(c.start - startAt, 0, sample) &&
    near(c.offset, 0, sample) &&
    c.length >= fileLength - IN_PLACE_TAIL_S
  return untouched && whole ? c.file : null
}
