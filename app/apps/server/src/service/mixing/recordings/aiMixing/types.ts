import type { AiMixingManifest, AiMixingNote } from './manifestSchema'
import type { PlanText } from '../../planText/planText'
import type { WavInfo } from '../analysis/types'

type ManifestTrack = AiMixingManifest['tracks'][number]

/** A track whose sound is there: its file, and where its samples are in it. */
export interface SourceTrack extends ManifestTrack {
  path: string
  wav: WavInfo
}

/** One of AI Mixing's recordings as its folder holds it. */
export interface SourceRecording {
  /** AI Mixing's id ("2026-10-14T09-28-36_x32"): the recording keeps it here, so it is never brought twice. */
  id: string
  dir: string
  manifest: AiMixingManifest
  /** The tracks whose sound is there. */
  tracks: SourceTrack[]
  notes: AiMixingNote[]
  durationMs: number
  /** What its sound takes on the disk. */
  bytes: number
  /** What it lacks, said to the person. */
  missing: PlanText[]
  /** Why there is nothing to hear in it: its files are gone or can't be read, or every track is silent. Null: there is. */
  noSound: PlanText | null
}

/** What was found before in a recording of `sourceKey`: whether there is any sound in it. */
export type HeardBefore = Record<string, boolean>

/** A recording already brought, to check (findRepairs): AI Mixing's folder it came from, and its files here. */
export interface ToCheck {
  id: string
  from: string
  tracks: { index: number; path: string }[]
}

/** What it needs: the tracks to copy again, and whether it is silent all through. */
export interface RepairPlan {
  id: string
  silent: boolean
  copies: { index: number; to: string; from: { path: string; wav: WavInfo } }[]
}

/** Whether a recording can be brought: it can, it is here (or on its way), AI Mixing still writes it, it has no sound. */
export type SourceState = 'new' | 'here' | 'importing' | 'running' | 'silent'

/** The import running now, for the app: how far it is, and why it waits. */
export interface AiMixingImportStatus {
  recordings: number
  done: number
  bytes: number
  bytesDone: number
  /** Why it waits (a service is live, a recording runs); it goes on by itself. */
  waiting: PlanText | null
}
