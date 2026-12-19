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

export type ShownUi =
  | MicPlacementUi
  | StagePositionUi
  | EqCurveUi
  | LevelTargetUi
  | BeforeAfterUi
  | ChoiceCardsUi
  | NumberInputUi
  | ChecklistUi
  | CustomUi

/** What a component that answers gives back: the answer's text, or null while there is none. */
export type UiAnswer = string | null
