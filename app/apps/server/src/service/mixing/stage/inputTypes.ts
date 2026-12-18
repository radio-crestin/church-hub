import type {
  MicType,
  PolarPattern,
  SourceKind,
  StageInput,
  Vec3,
} from './types'

/** A mic to add (name) or change (id): undefined keeps a field, null clears it. */
export interface StageMicInput {
  id?: string
  name?: string
  profileId?: string | null
  model?: string | null
  micType?: MicType | null
  pattern?: PolarPattern | null
  position?: Vec3
  aimDeg?: number
  tiltDeg?: number
  sourceId?: string | null
  input?: StageInput | null
  /** Replaces the whole notes text. */
  notes?: string
  /** Adds one dated line to the notes. */
  appendNote?: string
}

/** A source to add (name) or change (id): undefined keeps a field, null clears it. */
export interface StageSourceInput {
  id?: string
  name?: string
  kind?: SourceKind
  position?: Vec3
  aimDeg?: number
  footprint?: { width: number; depth: number } | null
  partOfId?: string | null
  inputs?: StageInput[]
  notes?: string
  appendNote?: string
}
