import { analysisTracks } from './analysisTracks'
import { prepostPairs } from './prepostPairs'
import type { CaptureTrack } from './types'
import { MixingInputError } from '../console/mixingErrors'
import { acousticsRequest } from '../measure/acoustics/acousticsRequest'

export interface AnalyzeInput {
  captureId?: string
  recordingId?: string
  /** Track numbers to analyse (a capture's, or a recording's USB numbers); all when left out. */
  tracks?: number[]
  /** Seconds into the source's window, and how long (at most 120 s). */
  startS?: number
  durationS?: number
  pairs?: { a: number; b: number; kind: 'delay' | 'prepost' }[]
  masking?: boolean
}

/** The audio process's limit: the maths is quick, reading 64 long tracks isn't. */
const timeoutMs = (tracks: number) => 60_000 + tracks * 5_000

interface MixResult {
  tracks: Record<string, unknown>[]
  masking: { a: number; b: number; bands: unknown[] }[]
  pairs: ({ a: number; b: number } & Record<string, unknown>)[]
}

/**
 * The mix analysis (the audio process's `acoustics.analyzeMix`, room_acoustics::mix) on a capture or a recording:
 * per track its levels, loudness, spectrum, ringing and build-ups; masking between tracks; the pairs asked, and on
 * a capture every channel sent at two points measured pre against post. Track numbers in and out are the source's.
 */
export async function analyzeAudio(input: AnalyzeInput, signal?: AbortSignal) {
  const source = analysisTracks(input)
  const chosen: CaptureTrack[] = input.tracks
    ? input.tracks.map((n) => {
        const track = source.tracks.find((t) => t.track === n)
        if (!track) {
          throw new MixingInputError(
            `No track ${n} (tracks ${source.tracks.map((t) => t.track).join(', ')}).`,
          )
        }
        return track
      })
    : source.tracks
  const position = new Map(chosen.map((t, i) => [t.track, i]))
  const pairs = [...(input.pairs ?? []), ...prepostPairs(chosen)].flatMap(
    (pair) => {
      const a = position.get(pair.a)
      const b = position.get(pair.b)
      if (a === undefined || b === undefined) {
        throw new MixingInputError(
          `Pair ${pair.a}-${pair.b} names a track not analysed.`,
        )
      }
      return [{ a, b, kind: pair.kind }]
    },
  )
  const unique = pairs.filter(
    (p, i) =>
      pairs.findIndex(
        (q) => q.a === p.a && q.b === p.b && q.kind === p.kind,
      ) === i,
  )
  const startS = (source.startS ?? 0) + (input.startS ?? 0)
  const durationS = Math.min(
    input.durationS ?? source.durationS ?? 30,
    source.durationS !== undefined
      ? source.durationS - (input.startS ?? 0)
      : 120,
    120,
  )
  if (!(durationS > 0)) {
    throw new MixingInputError('startS is past the end of the capture.')
  }
  signal?.throwIfAborted()
  const result = await acousticsRequest<MixResult>(
    'analyzeMix',
    {
      tracks: chosen.map((t) => ({ path: t.path, name: t.label })),
      startS,
      durationS,
      pairs: unique,
      masking: input.masking ?? true,
    },
    timeoutMs(chosen.length),
  )
  const number = (i: number) => chosen[i]?.track ?? i
  return {
    ...result,
    tracks: result.tracks.map((t, i) => {
      const { index: _index, name, ...measures } = t
      const track = chosen[i]
      return {
        track: track?.track,
        name,
        usb: track?.usb,
        channel: track?.channel,
        point: track?.point,
        ...measures,
      }
    }),
    masking: result.masking.map((m) => ({
      ...m,
      a: number(m.a),
      b: number(m.b),
    })),
    pairs: result.pairs.map((p) => ({ ...p, a: number(p.a), b: number(p.b) })),
  }
}
