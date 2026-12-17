import { dbToPosition, positionToDb } from './faderPosition'
import type { ParameterType } from '../types'

/** How a control's travel (0 bottom, 1 top) maps to its value, and its key steps. */
export interface ValueScale {
  min: number
  max: number
  toPosition: (value: number) => number
  fromPosition: (position: number) => number
  /** An arrow key's step; Shift takes `fine`. */
  step: number
  fine: number
  /** A drag's value: kept on whole steps, so a control moves in clear steps (Shift drags finely, unsnapped). */
  snap: (value: number) => number
}

const clamp01 = (p: number) => Math.min(1, Math.max(0, p))

/** Rounds to the step's precision: 0.25 dB steps stay on quarters, Hz to whole numbers. */
function roundTo(value: number, step: number): number {
  const decimals = Math.max(0, Math.ceil(-Math.log10(step)))
  return Number(value.toFixed(Math.min(decimals, 3)))
}

export function linearScale(
  min: number,
  max: number,
  step: number,
): ValueScale {
  return {
    min,
    max,
    toPosition: (v) => clamp01((v - min) / (max - min)),
    fromPosition: (p) => roundTo(min + clamp01(p) * (max - min), step / 10),
    step,
    fine: step / 10,
    snap: (v) => roundTo(min + Math.round((v - min) / step) * step, step),
  }
}

/** Frequencies and times: each octave takes the same travel. */
export function logScale(min: number, max: number): ValueScale {
  const span = Math.log(max / min)
  return {
    min,
    max,
    toPosition: (v) => clamp01(Math.log(Math.max(v, min) / min) / span),
    fromPosition: (p) => {
      const v = min * Math.exp(clamp01(p) * span)
      return roundTo(v, v >= 1000 ? 1 : v >= 10 ? 0.1 : 0.01)
    },
    // Arrow keys move a twentieth of the range; computed per value below.
    step: 0,
    fine: 0,
    // Two significant digits: 120 Hz, 1.2 kHz, 12 kHz; a Q of 0.71 or 4.5.
    snap: (v) => Number(v.toPrecision(2)),
  }
}

/** A fader drag's step: half a dB around the mix, coarser further down where it matters less. */
function faderStep(db: number): number {
  if (db >= -10) return 0.5
  if (db >= -30) return 1
  if (db >= -60) return 2
  return 5
}

/** The console's fader law: 0 dB three quarters up, -∞ at the bottom. */
export const FADER_SCALE: ValueScale = {
  min: -90,
  max: 10,
  toPosition: dbToPosition,
  fromPosition: positionToDb,
  step: 1,
  fine: 0.1,
  snap: (db) => Math.round(db / faderStep(db)) * faderStep(db),
}

/** The scale for a console parameter's type. */
export function scaleFor(type: ParameterType): ValueScale {
  switch (type.kind) {
    case 'level':
      return FADER_SCALE
    case 'logf':
      // An EQ band's Q is listed from 10 down to 0.3: the control turns up for a narrower band.
      return logScale(
        Math.min(type.min, type.max),
        Math.max(type.min, type.max),
      )
    case 'linf':
      return linearScale(type.min, type.max, type.step)
    case 'int':
      return linearScale(type.min, type.max, 1)
    default:
      return linearScale(0, 1, 1)
  }
}

/** The value an arrow key gives from `value`: a step, or on a log scale a 1/40 of the travel. */
export function stepValue(
  scale: ValueScale,
  value: number,
  direction: number,
  fine: boolean,
): number {
  if (scale.step === 0) {
    const travel = (fine ? 1 / 200 : 1 / 40) * direction
    return scale.fromPosition(scale.toPosition(value) + travel)
  }
  const next = value + direction * (fine ? scale.fine : scale.step)
  return Math.min(scale.max, Math.max(scale.min, roundTo(next, scale.fine)))
}
