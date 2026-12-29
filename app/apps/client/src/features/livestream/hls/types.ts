import type { S3Storage, S3StorageInput } from '~/features/s3-storage'

/** Mirrors the server's `HlsConfigView`: the secret never comes back. */
export type HlsConfig = S3Storage & {
  isEnabled: boolean
  /** The master playlist of the last stream that had video. */
  lastHlsUrl: string | null
}

/** What the settings page saves; an empty secret keeps the stored one. */
export type HlsConfigInput = S3StorageInput & { isEnabled: boolean }

/** Mirrors the server's `HlsUploadStatus`: the latest stream's upload. */
export interface HlsUploadStatus {
  state: 'idle' | 'live' | 'finishing' | 'done'
  folder: string | null
  hlsUrl: string | null
  /** Its page on the hub, for anyone to watch; null while it has none. */
  watchUrl: string | null
  /** Why it has none: anyone can list the bucket. */
  watchProblem: 'lists_files' | null
  eventsUrl: string | null
  hasVideo: boolean
  segmentsUploaded: number
  segmentsWaiting: number
  behindSeconds: number
  lastError: string | null
  updatedAt: number
}

export interface HlsTestResult {
  success: boolean
  error?: string
  /** Whether watch pages can play from the bucket, and what keeps them from it. */
  watchPage?:
    | 'ready'
    | 'wrong_address'
    | 'not_public'
    | 'no_cors'
    | 'lists_files'
  /** With `wrong_address`: the public address that opens the files. */
  publicAddress?: string
  /** The site whose pages those are. */
  hubOrigin?: string
}
