/** A file in the church's bucket, as media/index.json lists it by id. */
export interface CloudMediaEntry {
  hash: string
  size: number
  type: string
  /** Unix seconds; absent on files listed before it was kept. */
  createdAt?: number
  /** The name it was uploaded with; absent on older files. */
  name?: string
}

/** The church's uploaded media (churchhub-backend's media/index.json). */
export interface CloudMediaIndex {
  media: Record<string, CloudMediaEntry>
  /** Ids deleted from the gallery: devices delete their copies. */
  deleted: Record<string, { hash: string; deletedAt: number }>
}

/** Why a file stays on this computer only (the service refused it). */
export type LocalOnlyReason = 'file_too_large' | 'quota_exceeded'

/**
 * Where a gallery file is kept: in the church's storage, or not (yet), or
 * shipped with every app (`built_in`).
 */
export type CloudMediaState =
  | 'stored'
  | 'pending'
  | 'built_in'
  | LocalOnlyReason

/** The service's answer to a file: listed, or to upload, then ask again. */
export type CloudMediaPut =
  | { media: CloudMediaEntry & { id: string } }
  | { upload: { hash: string; url: string; headers: Record<string, string> } }
