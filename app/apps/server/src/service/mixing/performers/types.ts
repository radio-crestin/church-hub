export const PERFORMER_ROLES = [
  'lead-vocal',
  'backing-vocal',
  'rapper',
  'choir',
  'speaker',
  'instrumentalist',
] as const
export type PerformerRole = (typeof PERFORMER_ROLES)[number]

/** Range from low to high; "spoken" for a preacher or an MC. */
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
  /** How loud they usually sing into the mic. */
  level?: (typeof LOUDNESS)[number]
  problems?: VoiceProblem[]
  /** In their words: "3k gets harsh when she pushes the chorus". */
  problemNotes?: string
  micDistance?: (typeof MIC_DISTANCES)[number]
  /** Walks around, turns away from the mic. */
  movesAround?: boolean
  techniqueNotes?: string
}

export interface MonitorPreferences {
  kind?: (typeof MONITOR_KINDS)[number]
  /** The bus their wedge or in-ear transmitter is on. */
  bus?: number
  /** "own voice loud, keys and a little kick, no guitar". */
  wants?: string
}

/** Where the vocals sit and how the band should sound, for a band or one of its songs. */
export interface SoundTarget {
  genre?: string
  /** Recordings that sound the way it should. */
  references?: string[]
  /** "on top, dry and upfront", "inside the band, like a pad". */
  vocalPlace?: string
  /** "lead 4-6 dB over the backing". */
  leadVsBacking?: string
  notes?: string
}

/** A performer's channel as it was set for them: readable lines and the console's own scene lines. */
export interface ChannelSettings {
  id: string
  channel: number
  roomId: string | null
  /** Saved for one song: "<bandId>/<bandSongId>". */
  song: string | null
  summary: string[]
  lines: string[]
  why: string | null
  savedAt: number
}

export interface Performer {
  id: string
  name: string
  role: PerformerRole
  /** The Church Hub user this performer is, when linked. */
  userId: number | null
  voice: VoiceProfile
  monitor: MonitorPreferences
  bandIds: string[]
  notes: string | null
  createdAt: number
  updatedAt: number
}

/**
 * A song a band plays: a Church Hub song (`songId`; its title, key and tempo
 * come from the library) or a sound-only entry with its own name, key and
 * tempo.
 */
export interface BandSong {
  /** Unique within its band: "song-12" for library song 12. */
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
  createdAt: number
  updatedAt: number
}

/** undefined leaves a field alone, null clears it. */
export type Patch<T> = { [K in keyof T]?: T[K] | null }

export interface PerformerInput {
  id?: string
  name?: string
  role?: PerformerRole
  userId?: number | null
  voice?: Patch<VoiceProfile>
  monitor?: Patch<MonitorPreferences>
  bandIds?: string[]
  notes?: string | null
}

export interface BandInput {
  id?: string
  name?: string
  target?: Patch<SoundTarget>
}

export interface BandSongInput {
  /** The band song to change; a new one when left out. */
  id?: string
  /** A Church Hub song to link (its title, key and tempo come from the library). */
  songId?: number
  /** A sound-only song's own name, key and tempo. */
  name?: string
  key?: string | null
  tempoBpm?: number | null
  target?: Patch<SoundTarget>
}
