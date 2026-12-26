import type { PublicationPlan } from '../publications/planPublication'
import type { SharePlan } from '../shares/planShare'

/** What the helper that builds the church's song files does (songFilesJob). */
export type SongFilesTask =
  /** What a published category's folder lacks. */
  | { type: 'publication'; id: number }
  /** What a shared library's folder lacks. */
  | { type: 'share'; id: number; force: boolean }
  /** A category as one `.chsongs` file. */
  | { type: 'export'; categoryId: number; categoryName: string }

export interface SongFilesResults {
  publication: PublicationPlan | null
  share: SharePlan
  export: Uint8Array
}
