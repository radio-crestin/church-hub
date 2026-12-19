import type { z } from 'zod'

import type { eqBandSchema, spectrumPointSchema } from './schemas/eqCurve'
import type { QuestionUiInput } from './schemas/questionUiSchema'
import type { ringoutNotchSchema } from './schemas/ringout'

/** An agent-made component as a chat item keeps it: its compiled frame is fetched by hash (app_ui_html). */
export interface ShownCustomUi {
  type: 'custom'
  title: string
  /** The compiled frame's key: sha-256 of the source and its data. */
  hash: string
}

type EqBandUi = z.infer<typeof eqBandSchema>

/** An EQ curve, drawn over the one it replaces. */
export interface ShownEqCurveUi {
  type: 'eq-curve'
  label?: string
  bands: EqBandUi[]
  before?: EqBandUi[]
  spectrum?: z.infer<typeof spectrumPointSchema>[]
}

/** One knob, its arc drawn from `before` to `value`. */
export interface ShownKnob {
  label?: string
  /** The console's name for it ("dyn/thr"): the app names it when there is no label. */
  param?: string
  value: number
  before?: number
  min: number
  max: number
  unit?: string
  scale: 'linear' | 'log' | 'fader'
}

export interface ShownKnobUi {
  type: 'knob'
  label?: string
  knobs: ShownKnob[]
}

/** What a compressor's or gate's transfer curve is drawn from. */
export interface DynamicsValues {
  threshold: number
  ratio: number
  knee: number
  expander: boolean
  range: number
  mode: 'EXP2' | 'EXP3' | 'EXP4' | 'GATE' | 'DUCK'
}

export interface ShownDynamicsUi extends DynamicsValues {
  type: 'dynamics'
  label?: string
  device: 'compressor' | 'gate'
  before?: DynamicsValues
}

export interface StripValues {
  level: number
  pan: number | null
  muted: boolean
}

export interface ShownStripUi extends StripValues {
  type: 'strip'
  name?: string
  before?: StripValues
}

export interface ShownGeqUi {
  type: 'geq'
  label?: string
  bands: number[]
  before?: number[]
}

export interface ShownRingoutUi {
  type: 'ringout'
  label?: string
  notches: z.infer<typeof ringoutNotchSchema>[]
  rings: number[]
}

/** The mixer's own controls as a picture, with every value they draw filled in. */
export type ShownControlUi =
  | ShownEqCurveUi
  | ShownKnobUi
  | ShownDynamicsUi
  | ShownStripUi
  | ShownGeqUi
  | ShownRingoutUi

/** A component as the chat shows it: a predefined one as the agent gave it, a control with its values read, a custom one by its hash. */
export type ShownUi =
  | Exclude<QuestionUiInput, { type: 'custom' | ShownControlUi['type'] }>
  | ShownControlUi
  | ShownCustomUi
