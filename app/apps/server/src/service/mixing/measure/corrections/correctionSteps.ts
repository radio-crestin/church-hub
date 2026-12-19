import { parameterMeta } from '../../console/consoleParameters'
import type { OutputFamily } from '../../rooms/outputs/types'
import type { PeqBand } from '../store/types'
import type { MeasureStep } from '../types'

/** EQ bands on every mix Church Hub corrects. */
export const BANDS = 6
/** The X32's shortest output delay (ms): below it the delay stays off. */
const MIN_DELAY_MS = 0.3

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))
const round1 = (value: number) => Math.round(value * 10) / 10

export interface Corrections {
  peq?: PeqBand[]
  delayMs?: number
  invertPolarity?: boolean
}

function eqSteps(
  family: OutputFamily,
  eqPrefix: string,
  peq: PeqBand[],
): MeasureStep[] {
  const mode = `${eqPrefix}/eq/mode`
  // The corrections are parametric bands: in GEQ or TEQ mode they wouldn't act.
  const modeSteps = parameterMeta(family, mode)
    ? [{ address: mode, value: 'PEQ', purpose: 'EQ in PEQ mode' }]
    : []
  const bands = Array.from({ length: BANDS }, (_, i) => {
    const band = peq[i]
    const at = `${eqPrefix}/eq/${i + 1}`
    return [
      {
        address: `${at}/type`,
        value: band?.type ?? 'PEQ',
        purpose: `band ${i + 1} type`,
      },
      {
        address: `${at}/f`,
        value: clamp(band?.freqHz ?? 1000, 20, 20000),
        purpose: `band ${i + 1} frequency`,
      },
      {
        address: `${at}/g`,
        value: clamp(band?.gainDb ?? 0, -15, 15),
        purpose: band?.reason ?? `band ${i + 1} flat`,
      },
      {
        address: `${at}/q`,
        value: clamp(band?.q ?? 2, 0.3, 10),
        purpose: `band ${i + 1} Q`,
      },
    ]
  })
  return [
    { address: `${eqPrefix}/eq/on`, value: true, purpose: 'EQ on' },
    ...modeSteps,
    ...bands.flat(),
  ]
}

function alignmentSteps(
  output: number,
  delayMs: number,
  invertPolarity: boolean | undefined,
): MeasureStep[] {
  const out = `/outputs/main/${String(output).padStart(2, '0')}`
  const delayed = delayMs >= MIN_DELAY_MS
  return [
    { address: `${out}/delay/on`, value: delayed, purpose: 'alignment delay' },
    ...(delayed
      ? [
          {
            address: `${out}/delay/time`,
            value: round1(delayMs),
            purpose: 'alignment delay time',
          },
        ]
      : []),
    ...(invertPolarity !== undefined
      ? [
          {
            address: `${out}/invert`,
            value: invertPolarity,
            purpose: 'polarity',
          },
        ]
      : []),
  ]
}

/**
 * The console values that correct one speaker: the suggested PEQ bands on
 * its mix's EQ (unused bands flattened), and on an X32 the delay and
 * polarity of the physical output feeding it. What the console can't do
 * (X Air has no output delay or polarity) comes back as manual steps.
 */
export function correctionSteps(
  family: OutputFamily,
  eqPrefix: string,
  corrections: Corrections,
  physicalOutput?: number,
): { steps: MeasureStep[]; manual: string[] } {
  if (corrections.peq && corrections.peq.length > BANDS) {
    throw new Error(`At most ${BANDS} EQ bands on ${eqPrefix}`)
  }
  const steps = corrections.peq
    ? eqSteps(family, eqPrefix, corrections.peq)
    : []
  const manual: string[] = []
  const delayMs = corrections.delayMs ?? 0
  const wantsAlignment =
    delayMs >= 0.05 || corrections.invertPolarity !== undefined
  if (!wantsAlignment) return { steps, manual }
  if (family === 'x32' && physicalOutput) {
    steps.push(
      ...alignmentSteps(physicalOutput, delayMs, corrections.invertPolarity),
    )
    if (delayMs > 0 && delayMs < MIN_DELAY_MS) {
      manual.push(
        `Delay ${round1(delayMs)} ms is below the X32's ${MIN_DELAY_MS} ms minimum; left off.`,
      )
    }
    return { steps, manual }
  }
  const where =
    family === 'x32'
      ? 'pass physicalOutputs (the X32 output socket feeding this speaker) to set it on the console, or set it in the speaker or amp DSP'
      : 'X Air mixers have no output delay or polarity: set it in the speaker, amp or DSP'
  if (delayMs >= 0.05) manual.push(`Delay ${round1(delayMs)} ms: ${where}.`)
  if (corrections.invertPolarity) manual.push(`Invert polarity: ${where}.`)
  return { steps, manual }
}
