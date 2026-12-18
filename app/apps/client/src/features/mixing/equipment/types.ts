/** Mixing's mic library and a mic's response, as the equipment tools return them (server: service/mixing/equipment/types.ts). */

export type MicType = 'dynamic' | 'condenser' | 'ribbon' | 'boundary'

export type PolarPattern =
  | 'cardioid'
  | 'supercardioid'
  | 'hypercardioid'
  | 'omni'
  | 'wide-cardioid'
  | 'figure-8'
  | 'shotgun'

/** equipment_mic_library's row: a built-in model (or its saved copy) or one people added. */
export interface EquipmentMic {
  id: string
  name: string
  purpose: 'stage' | 'measurement'
  builtIn: boolean
  micType?: MicType
  patterns: PolarPattern[]
  phantom?: boolean
  hasResponseCurve: boolean
  typicalUses?: string[]
}

/** [Hz, dB]. */
export type ResponsePoint = [number, number]

export interface EqBand {
  type: 'peq' | 'low-shelf' | 'high-shelf' | 'hpf'
  hz: number
  gainDb?: number
  q?: number
  why: string
}

/** equipment_mic_response: the curve (0 dB at 1 kHz), its features, a starting EQ and the pattern's nulls. */
export interface MicReport {
  id: string
  name: string
  builtIn: boolean
  micType?: MicType
  maxSplDb?: number
  sensitivity?: string
  typicalUses?: string[]
  response: {
    source: string
    note?: string
    points: ResponsePoint[]
    lowCutHz?: number
    highCutHz?: number
    presencePeak?: { hz: number; db: number }
    compensationEq: EqBand[]
  } | null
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

/** What equipment_get_profile adds for a mic: where its values come from and its calibration. */
export interface MicProfileDetail {
  id: string
  name: string
  specSources?: string[]
  notes?: string
  calibration?: {
    type: 'generic' | 'per-unit' | 'unknown'
    serial?: string
    orientationDeg?: number
    sourceFile: string
    importedAt: string
    points: number
    maxDeviationDb: number
  }
}

export const MIC_FILTERS = ['all', 'stage', 'measurement', 'mine'] as const
export type MicFilter = (typeof MIC_FILTERS)[number]
