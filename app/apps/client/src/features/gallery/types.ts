import type { BackgroundMediaKind } from '~/features/background-media/service/types'

/** Which uploaded files the gallery shows: all of them, or one kind. */
export type GalleryFilter = 'all' | BackgroundMediaKind

/** Where a multi-file upload is: the file being sent and how many there are. */
export interface GalleryUploadProgress {
  current: number
  total: number
  /** Share of the current file sent (0–1), when it can be counted */
  sent?: number | null
}

/** Whether a file is being put on the screens, is there, or neither. */
export type GalleryPresentState = 'idle' | 'pending' | 'live'
