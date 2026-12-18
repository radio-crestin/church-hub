import { compensationEq } from './compensationEq'
import { ends } from './ends'
import { micAdvice } from './micAdvice'
import { micPatterns } from './micPatterns'
import { normalizeAt1k } from './normalizeAt1k'
import { patternGainDb } from './patternGainDb'
import { polarNulls } from './polarNulls'
import { responseAt } from './responseAt'
import { round } from './round'
import { OCTAVE_BANDS_HZ } from './sixthOctaveHz'
import { summarizeResponse } from './summarizeResponse'
import type {
  EqBand,
  MicProfile,
  PolarPattern,
  ResponsePoint,
  ResponseSummary,
} from './types'

const FIELDS = [
  'micType',
  'diaphragm',
  'phantomPower',
  'maxSplDb',
  'sensitivity',
  'typicalUses',
  'switches',
  'lowEnd',
] as const

export type MicReport = Pick<MicProfile, (typeof FIELDS)[number]> & {
  id: string
  name: string
  builtIn: boolean
  /** null when no datasheet curve or measurement is known: never guess one. */
  response:
    | (ResponseSummary & {
        source: string
        note?: string
        /** The curve, 0 dB at 1 kHz. */
        points: ResponsePoint[]
        octaveBandsDb: ResponsePoint[]
        compensationEq: EqBand[]
      })
    | null
  polar: {
    pattern: PolarPattern
    nullsDeg: number[]
    rearDb: number
    sideDb: number
    otherPatterns: PolarPattern[]
    note?: string
  } | null
  advice: string[]
}

/** A mic's response and pattern as a channel needs them: starting EQ, where feedback rings first, where wedges go. */
export function micReport(mic: MicProfile, pattern?: PolarPattern): MicReport {
  const patterns = micPatterns(mic)
  const main = pattern ?? patterns[0]
  const curve = mic.frequencyResponse
  const summary = curve ? summarizeResponse(curve.points) : null
  const normalized = curve ? normalizeAt1k(curve.points) : []
  const [minHz, maxHz] = ends(normalized.map(([f]) => f))
  const ownNulls = main === patterns[0] ? mic.rejection?.nullsDeg : undefined
  const nullsDeg = main ? polarNulls(main, ownNulls) : []
  const fields = Object.fromEntries(
    FIELDS.filter((key) => mic[key] !== undefined).map((key) => [
      key,
      mic[key],
    ]),
  )
  return {
    id: mic.id,
    name: mic.name,
    builtIn: Boolean(mic.builtIn),
    ...fields,
    response:
      curve && summary
        ? {
            source: curve.source,
            ...(curve.note && { note: curve.note }),
            ...summary,
            points: normalized,
            octaveBandsDb: OCTAVE_BANDS_HZ.filter(
              (f) => f >= minHz && f <= maxHz,
            ).map((f): ResponsePoint => [f, round(responseAt(normalized, f))]),
            compensationEq: compensationEq(curve.points),
          }
        : null,
    polar: main
      ? {
          pattern: main,
          nullsDeg,
          rearDb: round(patternGainDb(main, 180)),
          sideDb: round(patternGainDb(main, 90)),
          otherPatterns: patterns.filter((p) => p !== main),
          ...(mic.rejection?.note &&
            main === patterns[0] && { note: mic.rejection.note }),
        }
      : null,
    advice: micAdvice(
      mic,
      main,
      summary,
      nullsDeg.filter((d) => d <= 180),
    ),
  }
}
