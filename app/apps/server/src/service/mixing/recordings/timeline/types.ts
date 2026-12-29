import type { ChangeSource } from '../../changes/types'
import type { MixerFamily } from '../../family/mixerFamily'

/**
 * Who changed it: someone at the desk or in another app (`console`: the console, X32-Edit, X Air Edit, a phone), or
 * a Church Hub writer from the change log (`operator`, `automation`, `undo`, `ai`); `church-hub` is Church Hub's own
 * write the log hasn't named (yet).
 */
export type TimelineSource = ChangeSource | 'church-hub'

/** The console family a scene is in: the practice mixer is an X32. */
export type SceneFamily = MixerFamily

/** The whole console when a recording started (kind 'state', at 0 ms): its .scn lines. */
export interface TimelineState {
  family: SceneFamily
  /** When it was read (ISO), and how long the read took. */
  takenAt: string
  readMs: number
  lines: string[]
}

export interface MixerChange {
  /** Ms into the recording, on the clock of its audio (pauses left out). */
  t: number
  /** Wall-clock time it was seen (ISO). */
  at: string
  address: string
  /** "Ch 5 (Vocal) Comp Threshold" */
  name: string
  /** .scn tokens; old is null when it wasn't known. */
  old: string | null
  new: string
  oldDisplay: string
  newDisplay: string
  source: TimelineSource
  /** The agent ("Claude Code") or person who made it in Church Hub. */
  by?: string
  /** Why, as the change log says: a song's or scene's name, an AI request. */
  reason?: string
  /** Made while the recording was paused (or before audio came in): filed where it resumed. */
  paused?: true
}

/** A change as stored: its time is the row's atMs. */
export type StoredChange = Omit<MixerChange, 't'>

export interface StoredTimeline {
  state: TimelineState | null
  /** In time order, each with its row id. */
  changes: Array<MixerChange & { id: number }>
}

export interface ParameterSummary {
  address: string
  name: string
  count: number
  from: string | null
  to: string
  fromDisplay: string
  toDisplay: string
  firstT: number
  lastT: number
  sources: TimelineSource[]
}

export interface TimelineSummary {
  changeCount: number
  bySource: Partial<Record<TimelineSource, number>>
  /** One per parameter that changed, in the order they first changed. */
  parameters: ParameterSummary[]
  /** The same, in words. */
  lines: string[]
}

export interface StateDifference {
  address: string
  name: string
  a: string | null
  b: string | null
  aDisplay: string
  bDisplay: string
}

/** A moment of a recording: ms from its start (pauses left out), or its start or end. */
export type Moment = number | 'start' | 'end'
