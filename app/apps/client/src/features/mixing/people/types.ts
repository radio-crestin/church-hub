/** Performers, bands and their songs, as the mixing tools return them (server: service/mixing/performers/types.ts). */

export const PERFORMER_ROLES = [
  'lead-vocal',
  'backing-vocal',
  'rapper',
  'choir',
  'speaker',
  'instrumentalist',
] as const
export type PerformerRole = (typeof PERFORMER_ROLES)[number]

export const VOICE_TYPES = [
  'bass',
  'baritone',
  'tenor',
  'alto',
  'mezzo-soprano',
  'soprano',
  'spoken',
] as const
export type VoiceType = (typeof VOICE_TYPES)[number]

export const VOICE_PROBLEMS = [
  'boomy-low-mids',
  'muddy',
  'nasal',
  'harsh-2-4k',
  'thin',
  'sibilance',
  'plosives',
  'breathy',
  'too-quiet',
  'too-loud',
  'wide-dynamics',
] as const
export type VoiceProblem = (typeof VOICE_PROBLEMS)[number]

export const LOUDNESS = ['quiet', 'medium', 'loud'] as const
export const MIC_DISTANCES = [
  'on-the-grille',
  'close',
  'arm-length',
  'varies',
] as const
export const MONITOR_KINDS = ['wedge', 'iem', 'none'] as const

export interface VoiceProfile {
  type?: VoiceType
  level?: (typeof LOUDNESS)[number]
  problems?: VoiceProblem[]
  problemNotes?: string
  micDistance?: (typeof MIC_DISTANCES)[number]
  movesAround?: boolean
  techniqueNotes?: string
}

export interface MonitorPreferences {
  kind?: (typeof MONITOR_KINDS)[number]
  bus?: number
  wants?: string
}

/** Where the vocals sit and how the band should sound. */
export interface SoundTarget {
  genre?: string
  references?: string[]
  vocalPlace?: string
  leadVsBacking?: string
  notes?: string
}

export interface Performer {
  id: string
  name: string
  role: PerformerRole
  userId: number | null
  voice: VoiceProfile
  monitor: MonitorPreferences
  bandIds: string[]
  notes: string | null
}

/** A performer's channel as it was saved for them, newest first. */
export interface SavedSound {
  id: string
  channel: number
  /** Saved for one song: "<bandId>/<bandSongId>". */
  song: string | null
  summary: string[]
  why: string | null
  savedAt: number
}

/** performer_get: the performer with their saved sounds, bands and where they stand on the stage. */
export interface PerformerDetail extends Performer {
  lastSettings: SavedSound[]
  bands: { id: string; name: string }[]
  rooms: {
    roomId: string
    name: string
    mics: { id: string; name: string; channel?: number }[]
  }[]
}

/** A band's song: a library song (its title, key and tempo from the library) or a sound-only one. */
export interface BandSong {
  id: string
  bandId: string
  songId: number | null
  name: string
  key: string | null
  tempoBpm: number | null
  target: SoundTarget
}

export interface Band {
  id: string
  name: string
  target: SoundTarget
  songs: BandSong[]
  memberIds: string[]
}

/** Who or what a sound note is about. */
export type NoteSubject = { performerId: string } | { bandId: string }

export type PeopleTab = 'people' | 'bands'
