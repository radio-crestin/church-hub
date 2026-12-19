/** What kind of mic: a ribbon never gets phantom power, a condenser needs it. */
export const MIC_TYPES = [
  'dynamic',
  'condenser',
  'ribbon',
  'boundary',
  'other',
] as const
export type MicType = (typeof MIC_TYPES)[number]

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

export const SOURCE_KINDS = [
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
] as const
export type SourceKind = (typeof SOURCE_KINDS)[number]

/** Metres: x across the room from the front-left corner, y from the front wall, z up from the floor. */
export interface Vec3 {
  x: number
  y: number
  z: number
}

/** The console channel a mic or a DI'd source is plugged into. */
export interface StageInput {
  channel: number
}

/** One dated line of a mic's or a source's history, kept beside its free-text notes. */
export interface NoteLine {
  /** Local date, YYYY-MM-DD. */
  date: string
  text: string
  /** The agent's name, or "user". */
  by: string
}

/** A mic on stage: what it is, what it points at and the channel it feeds. */
export interface StageMic {
  id: string
  name: string
  /** Its model in the mic library or a profile of the user's: model, type and pattern come from it. */
  profileId?: string
  model?: string
  micType?: MicType
  pattern?: PolarPattern
  position?: Vec3
  /** 0 = toward the back wall (+y), positive = turned toward +x; tilt + up. */
  aimDeg?: number
  tiltDeg?: number
  /** The instrument or person it is aimed at. */
  sourceId?: string
  input?: StageInput
  notes?: string
  notesLog?: NoteLine[]
}

/** What makes the sound on stage: a singer, an amp, a kit and its drums, a DI'd keyboard, playback. */
export interface StageSource {
  id: string
  name: string
  kind: SourceKind
  position?: Vec3
  aimDeg?: number
  /** Floor size in metres. */
  footprint?: { width: number; depth: number }
  /** A drum belongs to its kit. */
  partOfId?: string
  /** Channels it reaches without a mic (DI, line out, playback). */
  inputs?: StageInput[]
  notes?: string
  notesLog?: NoteLine[]
}

/** A performer on this stage: the mics they usually sing into and the instruments they play. */
export interface StagePerformer {
  performerId: string
  micIds: string[]
  sourceIds: string[]
}

/** Someone other than the usual singer on a mic, for one song of a band or one event. */
export interface SingerChange {
  micId: string
  performerId: string
  /** "<bandId>/<bandSongId>". */
  song?: string
  event?: string
}

/** A room's stage. */
export interface Stage {
  roomId: string
  mics: StageMic[]
  sources: StageSource[]
  performers: StagePerformer[]
  singerChanges: SingerChange[]
  updatedAt: number | null
}
