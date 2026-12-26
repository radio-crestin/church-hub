import type { KeptBody } from '../../heavy-work/request-body/types'
import type { BatchImportSongInput } from '../types'

/** What POST /api/songs/batch is sent. */
export interface SongsImportRequest {
  songs: BatchImportSongInput[]
  categoryId?: number | null
  overwriteDuplicates?: boolean
  skipManuallyEdited?: boolean
}

export interface SongsImportTask {
  body: KeptBody
  /** Its sender may edit songs, not only add them. */
  mayOverwrite: boolean
}
