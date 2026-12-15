import { SyncError } from '../SyncError'
import { mediaName } from './mediaName'

/** A file a device lists in the church's media (or asks to upload). */
export interface MediaUploadRequest {
  hash: string
  size: number
  type: string
  /** The church PC's own id for it (`<uuid>.<ext>`); others get one made. */
  id?: string
  /** The name it was uploaded with, listed with it. */
  name?: string
}

const HASH = /^[0-9a-f]{64}$/
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{2,4}$/

function invalid(message: string): never {
  throw new SyncError(400, 'invalid_request', message)
}

/** The body of `POST media/items`. The type is checked by putMediaItem. */
export function parseMediaUpload(body: unknown): MediaUploadRequest {
  const raw = (body ?? {}) as Partial<Record<keyof MediaUploadRequest, unknown>>
  if (typeof raw.hash !== 'string' || !HASH.test(raw.hash)) invalid('Invalid hash')
  if (!Number.isSafeInteger(raw.size) || (raw.size as number) <= 0) invalid('Invalid size')
  if (typeof raw.type !== 'string') invalid('Invalid type')
  if (raw.id !== undefined && (typeof raw.id !== 'string' || !ID.test(raw.id))) {
    invalid('Invalid media id')
  }
  if (raw.name !== undefined && typeof raw.name !== 'string') invalid('Invalid name')
  const name = raw.name === undefined ? undefined : mediaName(raw.name as string)
  return {
    hash: raw.hash,
    size: raw.size as number,
    type: raw.type,
    ...(raw.id !== undefined && { id: raw.id as string }),
    ...(name && { name }),
  }
}
