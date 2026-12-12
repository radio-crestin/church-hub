import type {
  S3Storage,
  S3StorageInput,
  S3StorageView,
} from '../../../s3-storage'

/** Where each livestream's HLS goes, and whether it goes at all. */
export interface HlsConfig extends S3Storage {
  isEnabled: boolean
  /** The master playlist of the last stream that had video. */
  lastHlsUrl: string | null
}

/** The config as the client sees it: the secret never leaves the server. */
export type HlsConfigView = S3StorageView & {
  isEnabled: boolean
  lastHlsUrl: string | null
}

/** What the settings page saves. An empty secret keeps the stored one. */
export type HlsConfigInput = S3StorageInput & { isEnabled: boolean }
