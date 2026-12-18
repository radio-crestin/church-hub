// The effects rack's starting effects, each parameter at its place and scale
// in /fx/N/par/NN (the X32 OSC protocol's effects parameters for Hall, Plate,
// Ambience and Stereo Delay; X Air runs the same effects). An X32 parameter is
// a 0-100 % position on its scale, linear or logarithmic; an X Air one a
// position on the effect's own scale, in its own steps (xair-fx-table.ts).
import { fxFromWire, fxParam, fxToWire } from '@church-hub/mixer-osc'

import type { ConsoleModel, EqBandPlan, FxParamPlan, FxUse } from '../types'

interface ParamScale {
  par: number
  name: string
  unit: string
  min: number
  max: number
  log?: boolean
}

const reverbScales = (decayMax: number, decayMin = 0.2): ParamScale[] => [
  { par: 1, name: 'Pre-delay', unit: 'ms', min: 0, max: 200 },
  { par: 2, name: 'Decay', unit: 's', min: decayMin, max: decayMax, log: true },
  { par: 7, name: 'Lo cut', unit: 'Hz', min: 10, max: 500, log: true },
  { par: 8, name: 'Hi cut', unit: 'Hz', min: 200, max: 20000, log: true },
]

const SCALES: Record<string, ParamScale[]> = {
  HALL: reverbScales(5),
  PLAT: reverbScales(10),
  AMBI: reverbScales(7.3),
  DLY: [
    { par: 1, name: 'Mix', unit: '%', min: 0, max: 100 },
    { par: 2, name: 'Time', unit: 'ms', min: 0, max: 3000 },
    { par: 7, name: 'Lo cut', unit: 'Hz', min: 10, max: 500, log: true },
    { par: 8, name: 'Hi cut', unit: 'Hz', min: 200, max: 20000, log: true },
    { par: 10, name: 'Feedback L', unit: '%', min: 1, max: 100 },
    { par: 11, name: 'Feedback R', unit: '%', min: 1, max: 100 },
  ],
}

/** A value's position on its scale, in whole percent (the resolution of /fx/N/par). */
function toPercent(scale: ParamScale, value: number): number {
  const v = Math.min(scale.max, Math.max(scale.min, value))
  const t = scale.log
    ? Math.log(v / scale.min) / Math.log(scale.max / scale.min)
    : (v - scale.min) / (scale.max - scale.min)
  return Math.round(t * 100)
}

/** The value a whole percent lands on, so the plan shows what the console really does. */
function fromPercent(scale: ParamScale, percent: number): number {
  const t = percent / 100
  const v = scale.log
    ? scale.min * (scale.max / scale.min) ** t
    : scale.min + t * (scale.max - scale.min)
  return v >= 100 ? Math.round(v) : Number(v.toFixed(v >= 10 ? 0 : 2))
}

/** Each value where the console lands it: X32 on whole percent, X Air on its effect's own steps. */
function params(
  model: ConsoleModel,
  type: string,
  values: Record<string, number>,
): FxParamPlan[] {
  return (SCALES[type] ?? []).flatMap((scale) => {
    const given = values[scale.name]
    if (given === undefined) return []
    const named = { par: scale.par, name: scale.name, unit: scale.unit }
    const xair = model === 'xair' ? fxParam(type, scale.par) : undefined
    if (xair) {
      const wire = fxToWire(xair, given)
      return [
        {
          ...named,
          percent: Math.round(wire * 100),
          value: fxFromWire(xair, wire),
        },
      ]
    }
    const percent = toPercent(scale, given)
    return [{ ...named, percent, value: fromPercent(scale, percent) }]
  })
}

export interface FxPreset {
  use: FxUse
  type: string
  name: string
  params: FxParamPlan[]
  /** EQ on the return: a reverb's low end muddies the mix, its top end makes it splashy. */
  returnEq: EqBandPlan[]
  why: string
}

const returnEq = (lowCutHz: number, highCutHz: number): EqBandPlan[] => [
  {
    band: 1,
    type: 'LCut',
    hz: lowCutHz,
    gainDb: 0,
    q: 0.7,
    why: "a reverb's low end is mud",
  },
  {
    band: 4,
    type: 'HCut',
    hz: highCutHz,
    gainDb: 0,
    q: 0.7,
    why: 'a darker return sits behind the dry sound',
  },
]

/** A quarter note at the tempo, the classic vocal delay. */
const delayMs = (tempoBpm?: number) =>
  tempoBpm ? Math.round(60000 / tempoBpm) : 375

/** The effect a send slot starts with, for what it carries. */
export function fxPreset(
  model: ConsoleModel,
  use: FxUse,
  tempoBpm?: number,
): FxPreset {
  switch (use) {
    case 'vocal-plate':
      return {
        use,
        type: 'PLAT',
        name: 'Vox Plate',
        params: params(model, 'PLAT', {
          'Pre-delay': 40,
          Decay: 1.6,
          'Lo cut': 150,
          'Hi cut': 8000,
        }),
        returnEq: returnEq(150, 8000),
        why: 'a plate is dense and bright and flatters a voice; 40 ms of pre-delay keeps the words clear before the tail',
      }
    case 'drum-room':
      return {
        use,
        type: 'AMBI',
        name: 'Drum Room',
        params: params(model, 'AMBI', {
          'Pre-delay': 5,
          Decay: 0.8,
          'Lo cut': 120,
          'Hi cut': 9000,
        }),
        returnEq: returnEq(120, 9000),
        why: 'a short ambience gives the snare and toms a room without washing out the groove',
      }
    case 'vocal-delay': {
      const plan = params(model, 'DLY', {
        Mix: 100,
        Time: delayMs(tempoBpm),
        'Lo cut': 200,
        'Hi cut': 6000,
        'Feedback L': 25,
        'Feedback R': 25,
      })
      const ms = plan.find((p) => p.name === 'Time')?.value
      return {
        use,
        type: 'DLY',
        name: 'Vox Delay',
        params: plan,
        returnEq: returnEq(200, 6000),
        why: `a quarter-note delay (${ms} ms${tempoBpm ? ` at ${tempoBpm} BPM` : ''}, as close as the console's steps allow; tap it per song) thickens the vocal; filtered repeats stay behind the words; 100 % wet because it is on a send`,
      }
    }
    case 'hall':
      return {
        use,
        type: 'HALL',
        name: 'Hall',
        params: params(model, 'HALL', {
          'Pre-delay': 25,
          Decay: 2.2,
          'Lo cut': 200,
          'Hi cut': 7000,
        }),
        returnEq: returnEq(200, 7000),
        why: 'a longer, softer space for keys, piano and slow songs',
      }
  }
}
