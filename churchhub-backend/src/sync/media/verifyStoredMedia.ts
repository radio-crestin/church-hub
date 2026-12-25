import type { ChurchState, SyncStore } from '../state/ChurchState'
import { SyncError } from '../SyncError'
import type { MediaUploadRequest } from './parseMediaUpload'
import { SNIFF_BYTES, sniffMediaType } from './sniffMediaType'
import { updateMediaIndex } from './updateMediaIndex'

/**
 * Objects up to this size are hashed here after their upload: the store
 * may not check the signed sha256 checksum. Larger ones (videos) rely on
 * that checksum and on the church PC, which hashes every copy it pulls.
 */
const HASHED_UP_TO_BYTES = 32 * 1024 ** 2

const toHex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('')

/** Why a new object isn't the file it was signed for, or null when it is. */
async function mismatch(
  store: SyncStore,
  key: string,
  file: MediaUploadRequest,
  stored: { size: number; type: string }
): Promise<string | null> {
  if (stored.size !== file.size || stored.type !== file.type) return 'another size or type'
  const start = await store.bucket.readStart(key, SNIFF_BYTES)
  if (!start || !sniffMediaType(stored.type, start)) return 'not the type it claims'
  if (stored.size > HASHED_UP_TO_BYTES) return null
  const object = await store.bucket.get(key)
  if (!object) return 'gone'
  const hash = toHex(await crypto.subtle.digest('SHA-256', object.bytes))
  return hash === file.hash ? null : 'other bytes than its hash'
}

/**
 * Whether a listed file is in the bucket under its hash; stored with
 * another length or type than the file sent, it is refused.
 */
export async function verifyListedMedia(
  store: SyncStore,
  key: string,
  file: MediaUploadRequest
): Promise<boolean> {
  const head = await store.bucket.head(key)
  if (!head) return false
  if (head.size !== file.size || head.type !== file.type) {
    throw new SyncError(409, 'media_conflict', 'This file is stored with another size or type')
  }
  return true
}

/**
 * Whether a new object (no id lists its hash yet) is at `key`: it must be
 * exactly the file it was signed for (its length, type, first bytes and, up
 * to 32 MiB, its sha256), or it is deleted with its pending upload and refused.
 */
export async function verifyNewMedia(
  store: SyncStore,
  state: ChurchState,
  key: string,
  file: MediaUploadRequest
): Promise<boolean> {
  const head = await store.bucket.head(key)
  if (!head) return false
  const wrong = await mismatch(store, key, file, head)
  if (!wrong) return true
  await store.bucket.delete(key)
  await updateMediaIndex(store.bucket, state, (index) => {
    delete index.pending[file.hash]
  })
  const code = wrong === 'not the type it claims' ? 'unsupported_type' : 'media_conflict'
  throw new SyncError(code === 'unsupported_type' ? 415 : 409, code, `The upload is ${wrong}`)
}
