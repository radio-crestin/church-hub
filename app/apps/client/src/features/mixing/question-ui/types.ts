/**
 * The components an agent shows with a question (ask_user's `ui`) or as an
 * explanation (show_ui), as the server sends them
 * (service/mixing/question-ui/schemas, defaults filled in).
 */
export type MicSource =
  | 'vocal'
  | 'speech'
  | 'pulpit'
  | 'choir'
  | 'acoustic-guitar'
  | 'guitar-cab'
  | 'bass-cab'
  | 'kick'
  | 'snare'
  | 'tom'
  | 'hi-hat'
  | 'overheads'
  | 'piano'
  | 'organ'
  | 'keyboard-amp'
  | 'strings'
  | 'brass'
  | 'woodwind'

export type MicType =
  | 'dynamic'
  | 'small-condenser'
  | 'large-condenser'
  | 'ribbon'
  | 'lavalier'
  | 'headset'
  | 'boundary'
  | 'shotgun'

export type PolarPattern =
  | 'cardioid'
  | 'supercardioid'
  | 'hypercardioid'
  | 'omni'
  | 'figure-8'
  | 'shotgun'

export interface MicPlacementUi {
  type: 'mic-placement'
  source: MicSource
  label?: string
  mic: { model?: string; type: MicType; pattern: PolarPattern }
  /** From the capsule to the source. */
  distanceCm: number
  /** Seen from above: 0 points straight at the source, positive turned right. */
  offAxisDeg: number
  /** Seen from above: sideways from the source's centre, positive right. */
  offsetCm: number
  heightCm?: number
  sourceHeightCm?: number
  /** Seen from the side: positive up, negative down. */
  tiltDeg: number
  aimAt?: string
  note?: string
}

export type StageItemKind =
  | 'mic'
  | 'singer'
  | 'speaker'
  | 'pulpit'
  | 'choir'
  | 'instrument'
  | 'wedge'
  | 'main-speaker'
  | 'camera'
  | 'other'

export interface StagePositionUi {
  type: 'stage-position'
  widthM: number
  depthM: number
  items: {
    label: string
    kind: StageItemKind
    /** Metres from the left edge, as the audience sees it. */
    x: number
    /** Metres from the front edge. */
    y: number
    /** 0 faces the audience, 90 stage right. */
    facingDeg?: number
    highlight: boolean
  }[]
  /** The person taps a spot: the answer. */
  pick: boolean
}

export interface EqBandUi {
  type: 'peq' | 'lowshelf' | 'highshelf' | 'highpass' | 'lowpass'
  f: number
  g: number
  q: number
}

export interface EqCurveUi {
  type: 'eq-curve'
  label?: string
  bands: EqBandUi[]
  before?: EqBandUi[]
  /** Drawn faint under the curves, low to high. */
  spectrum?: { f: number; db: number }[]
}

/** One knob, its arc drawn from `before` to `value`. */
export interface ShownKnobValue {
  label?: string
  /** The console's name for it ("dyn/thr"): named by the app when there is no label. */
  param?: string
  value: number
  before?: number
  min: number
  max: number
  unit?: string
  scale: 'linear' | 'log' | 'fader'
}

export interface KnobUi {
  type: 'knob'
  label?: string
  knobs: ShownKnobValue[]
}

/** What a compressor's or gate's transfer curve is drawn from. */
export interface DynamicsValues {
  threshold: number
  ratio: number
  /** The console's knee, 0-5. */
  knee: number
  expander: boolean
  range: number
  mode: 'EXP2' | 'EXP3' | 'EXP4' | 'GATE' | 'DUCK'
}

export interface DynamicsUi extends DynamicsValues {
  type: 'dynamics'
  label?: string
  device: 'compressor' | 'gate'
  before?: DynamicsValues
}

export interface StripValues {
  level: number
  /** -100 (left) to 100 (right); null on a strip without pan. */
  pan: number | null
  muted: boolean
}

export interface StripUi extends StripValues {
  type: 'strip'
  name?: string
  before?: StripValues
}

export interface GeqUi {
  type: 'geq'
  label?: string
  /** 31 gains, dB, 20 Hz to 20 kHz. */
  bands: number[]
  before?: number[]
}

export interface RingoutUi {
  type: 'ringout'
  label?: string
  notches: { hz: number; gainDb: number; q: number }[]
  /** Feedback heard with no notch yet, Hz. */
  rings: number[]
}

export interface LevelTargetUi {
  type: 'level-target'
  label: string
  unit: 'dBFS' | 'dB' | 'dB SPL' | 'LUFS'
  value?: number
  min: number
  max: number
  scaleMin: number
  scaleMax: number
}

export interface BeforeAfterUi {
  type: 'before-after'
  beforeLabel?: string
  afterLabel?: string
  rows: { name: string; before: string; after: string }[]
}

export interface ChoiceCardsUi {
  type: 'choice-cards'
  multiSelect: boolean
  cards: {
    label: string
    description?: string
    details?: string[]
    recommended: boolean
  }[]
}

export interface NumberInputUi {
  type: 'number'
  label: string
  min: number
  max: number
  step: number
  value?: number
  unit?: string
  slider: boolean
}

export interface ChecklistUi {
  type: 'checklist'
  items: { label: string; detail?: string; checked: boolean }[]
}

/** An agent-made component: its frame is fetched by hash (app_ui_html). */
export interface CustomUi {
  type: 'custom'
  title: string
  hash: string
}

/** The mixer's own controls, drawn as a picture of values. */
export type ControlUi =
  | EqCurveUi
  | KnobUi
  | DynamicsUi
  | StripUi
  | GeqUi
  | RingoutUi

export type ShownUi =
  | MicPlacementUi
  | StagePositionUi
  | ControlUi
  | LevelTargetUi
  | BeforeAfterUi
  | ChoiceCardsUi
  | NumberInputUi
  | ChecklistUi
  | CustomUi

/** What a component that answers gives back: the answer's text, or null while there is none. */
export type UiAnswer = string | null
