/** A room's stage, as stage_get returns it (service/mixing/stage/types.ts). */
export type MicType = 'dynamic' | 'condenser' | 'ribbon' | 'boundary' | 'other'

export type SourceKind =
  | 'vocalist'
  | 'guitar-amp'
  | 'bass-amp'
  | 'acoustic-guitar'
  | 'piano'
  | 'keys'
  | 'drum-kit'
  | 'drum'
  | 'di-box'
  | 'playback'
  | 'other'

export const SOURCE_KINDS: SourceKind[] = [
  'vocalist',
  'guitar-amp',
  'bass-amp',
  'acoustic-guitar',
  'piano',
  'keys',
  'drum-kit',
  'drum',
  'di-box',
  'playback',
  'other',
]

export interface StageInput {
  channel: number
}

export interface StageMic {
  id: string
  name: string
  profileId?: string
  model?: string
  micType?: MicType
  pattern?: string
  sourceId?: string
  input?: StageInput
  notes?: string
}

export interface StageSource {
  id: string
  name: string
  kind: SourceKind
  partOfId?: string
  inputs?: StageInput[]
  notes?: string
}

export interface StagePerformer {
  performerId: string
  micIds: string[]
  sourceIds: string[]
}

export interface SingerChange {
  micId: string
  performerId: string
  song?: string
  event?: string
}

export interface Stage {
  room: { id: string; name: string }
  mics: StageMic[]
  sources: StageSource[]
  performers: StagePerformer[]
  singerChanges: SingerChange[]
  people: { id: string; name: string; role: string }[]
  conflicts: string[]
}

/** A console channel as room_list_inputs reads it. */
export interface LiveInput {
  channel: number
  label: string
  name?: string
  source?: string
  input?: number
  sharesInputWith?: number[]
  gainDb?: number
  phantom?: boolean
  note?: string
  linked?: string[]
}

export interface LiveInputs {
  live: boolean
  console: string
  inputs: LiveInput[]
}

/** A mic the library has (equipment_mic_library). */
export interface LibraryMic {
  id: string
  name: string
  purpose: 'stage' | 'measurement'
  builtIn: boolean
  micType?: MicType
  patterns: string[]
  phantom?: boolean
}

/** What the stage editor has open. */
export type StageSelection =
  | { kind: 'mic'; id: string | null }
  | { kind: 'source'; id: string | null }
  | null
