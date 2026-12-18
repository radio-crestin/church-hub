export type EquipmentKind = 'mic' | 'speaker'

export type MicType = 'dynamic' | 'condenser' | 'ribbon' | 'boundary' | 'other'

export const POLAR_PATTERNS = [
  'cardioid',
  'supercardioid',
  'hypercardioid',
  'omni',
  'wide-cardioid',
  'figure-8',
  'shotgun',
] as const

export type PolarPattern = (typeof POLAR_PATTERNS)[number]

/** [Hz, dB] with increasing frequency. */
export type ResponsePoint = [number, number]

/** A calibration file's row: [Hz, dB] or [Hz, dB, phase in degrees]. */
export type CalibrationRow = [number, number] | [number, number, number]

/** A published frequency response: dB relative to 1 kHz, and where it comes from. */
export interface ResponseCurve {
  points: ResponsePoint[]
  /** Datasheet (with page) or measurement the curve was read from, or the imported file. */
  source: string
  /** How it was taken: distance, switch setting, how it was read off the chart. */
  note?: string
  importedAt?: string
}

/** A measurement mic's calibration as imported (its table is kept apart, for measurements). */
export interface CalibrationSummary {
  /** The URL, file path, upload or pasted text it came from. */
  source: string
  sourceFile: string
  /** The file inside a .zip it was read from. */
  member: string | null
  importedAt: string
  type: 'generic' | 'per-unit' | 'unknown'
  serial?: string
  /** 0 = capsule pointing at the speaker, 90 = pointing at the ceiling. */
  orientationDeg?: number
  points: number
  minHz: number
  maxHz: number
  maxDeviationDb: number
  hasPhase: boolean
  /** miniDSP-style "Sens Factor" header, in dB, when present. */
  sensitivityFactorDb?: number
  warnings: string[]
}

/** An official calibration download for a mic model. */
export interface CalibrationDownload {
  url: string
  label: string
  type: 'generic' | 'per-unit'
  foundOn: string
}

/** dBFS the capture reads for a 94 dB SPL tone: turns levels into dB SPL. */
export interface LevelReference {
  dbfsAt94DbSpl: number
  gainDb?: number
  note?: string
}

interface ProfileBase {
  id: string
  name: string
  /** One of the built-in models, not saved (edited) yet. */
  builtIn?: boolean
  manufacturer?: string
  model?: string
  maxSplDb?: number
  impedanceOhms?: number
  specSources?: string[]
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface MicProfile extends ProfileBase {
  kind: 'mic'
  /** measurement = room measurement mic; stage = a vocal or instrument mic. */
  purpose?: 'measurement' | 'stage'
  micType?: Exclude<MicType, 'other'>
  diaphragm?: 'small' | 'large'
  capsule?: string
  /** As the datasheet words it, e.g. "omnidirectional". */
  pattern?: string
  /** Its patterns, the main one first. */
  polarPatterns?: PolarPattern[]
  /** Where it rejects most, off its axis (one side; mirrored on the other). */
  rejection?: { nullsDeg: number[]; note?: string }
  frequencyResponse?: ResponseCurve
  presencePeak?: { hz: number; db: number }
  lowEnd?: string
  switches?: string[]
  typicalUses?: string[]
  connection?: 'xlr' | 'usb'
  frequencyRange?: { minHz: number; maxHz: number }
  sensitivity?: string
  sensitivityDbvPerPa?: number
  phantomPower?: { required: boolean; minVolts?: number; maxVolts?: number }
  selfNoiseDbA?: number
  responseDeviations?: string
  calibration?: CalibrationSummary
  calibrationDownloads?: CalibrationDownload[]
  levelReference?: LevelReference
}

export interface SpeakerDriver {
  role:
    | 'woofer'
    | 'midrange'
    | 'tweeter'
    | 'compression-driver'
    | 'subwoofer'
    | 'full-range'
    | 'other'
  sizeInches?: number
  description?: string
}

export interface SpeakerProfile extends ProfileBase {
  kind: 'speaker'
  amplification?: 'active' | 'passive'
  category?:
    | 'full-range'
    | 'subwoofer'
    | 'stage-monitor'
    | 'studio-monitor'
    | 'column'
    | 'line-array'
    | 'other'
  drivers?: SpeakerDriver[]
  frequencyRange3Db?: { minHz: number; maxHz: number }
  frequencyRange10Db?: { minHz: number; maxHz: number }
  /** As stated when no tolerance is given, e.g. "65 Hz - 20 kHz". */
  frequencyRangeStated?: string
  maxSplNote?: string
  amplifierPower?: string
  powerHandlingW?: number
  sensitivityDb?: number
  dispersion?: {
    horizontalDeg: number
    verticalDeg: number
    rotatableHorn?: boolean
  }
  crossover?: { frequenciesHz: number[]; note?: string }
  dspControls?: string[]
  weightKg?: number
  dimensionsMm?: string
  mounting?: string
  recommendedPlacement?: string
}

export type EquipmentProfile = MicProfile | SpeakerProfile

type Saved = 'kind' | 'id' | 'builtIn' | 'createdAt' | 'updatedAt'

export type MicProfileInput = Partial<
  Omit<MicProfile, Saved | 'calibration'>
> & { name: string }

export type SpeakerProfileInput = Partial<Omit<SpeakerProfile, Saved>> & {
  name: string
}

export type EquipmentInput =
  | ({ kind: 'mic' } & MicProfileInput)
  | ({ kind: 'speaker' } & SpeakerProfileInput)

/** A built-in model: its datasheet values and the names people call it by. */
export type KnownMic = MicProfileInput & { aliases: string[] }
export type KnownSpeaker = SpeakerProfileInput & { aliases: string[] }

/** What the stage needs of a mic model (library or saved profile). */
export interface MicLookup {
  id: string
  name: string
  model: string
  micType?: MicType
  pattern?: PolarPattern
  phantom?: boolean
  diaphragm?: 'small' | 'large'
  sensitivityDbvPerPa?: number
  /** Pads, low-cut and contour switches on the body. */
  switches?: string[]
  builtIn: boolean
}

/** A calibration or response file as read: its bytes, its name and what it came from. */
export interface EquipmentFile {
  bytes: Uint8Array
  fileName: string
  source: string
}

/** Where an imported file comes from: pasted text, a URL or path, or uploaded bytes. */
export type EquipmentFileSource =
  | { text: string; fileName?: string }
  | { source: string }
  | { bytes: Uint8Array; fileName: string }

/** One table found in a file: the file's (or zip member's) name, its rows and header info. */
export interface FoundTable {
  name: string
  rows: CalibrationRow[]
  sensFactorDb: number | null
  serial: string | null
}

/** A bump or dip of the response. */
export interface ResponseFeature {
  kind: 'peak' | 'dip'
  hz: number
  db: number
  /** Width at half the height, in octaves. */
  widthOct: number
}

export interface ResponseSummary {
  /** -3 dB below 1 kHz, when the curve falls that far. */
  lowCutHz?: number
  /** -3 dB above 1 kHz. */
  highCutHz?: number
  /** Largest rise between 2 and 10 kHz, when it is at least 2 dB. */
  presencePeak?: { hz: number; db: number }
  /** Every bump or dip of 2 dB or more between 100 Hz and 12 kHz. */
  features: ResponseFeature[]
}

export interface EqBand {
  type: 'peq' | 'low-shelf' | 'high-shelf' | 'hpf'
  hz: number
  gainDb?: number
  q?: number
  why: string
}
