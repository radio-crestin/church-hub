import { churchPrefix } from '../churchPrefix'
import type { ChurchState, SyncStore } from '../state/ChurchState'
import { SyncError } from '../SyncError'
import type { SyncCaller } from '../types'
import { type MediaEntry, type MediaIndex, mediaKey, readMediaIndex } from './mediaIndex'
import { type MediaLimits, maxFileBytes } from './mediaLimits'
import { findMediaType, type MediaType } from './mediaTypes'
import { mediaUsage } from './mediaUsage'
import type { MediaUploadRequest } from './parseMediaUpload'
import { type MediaUpload, presignMediaUpload, UPLOAD_TTL_SECONDS } from './presignMediaUpload'
import { SNIFF_BYTES, sniffMediaType } from './sniffMediaType'
import { updateMediaIndex } from './updateMediaIndex'

export type ListedMedia = MediaEntry & { id: string }

/** Uploads a church may have handed out and not listed at once. */
export const MAX_PENDING_UPLOADS = 50

/** Listed (the file is the church's now), or to upload, then call again. */
export type PutMediaResult = { media: ListedMedia } | { upload: MediaUpload }

function checkedType(file: MediaUploadRequest, limits: MediaLimits): MediaType {
  const mediaType = findMediaType(file.type)
  if (!mediaType) {
    throw new SyncError(415, 'unsupported_type', `Unsupported media type ${file.type}`)
  }
  const maxBytes = maxFileBytes(mediaType.kind, limits)
  if (file.size > maxBytes) {
    throw new SyncError(413, 'file_too_large', 'The file is too large', { maxBytes })
  }
  if (file.id && !file.id.endsWith(`.${mediaType.extension}`)) {
    throw new SyncError(400, 'invalid_request', 'The media id does not match its type')
  }
  return mediaType
}

/** The id this file is (or will be) listed under, when the index has it. */
function listedId(index: MediaIndex, file: MediaUploadRequest): string | null {
  if (file.id) {
    const entry = index.media[file.id]
    if (!entry) return null
    if (entry.hash !== file.hash) {
      throw new SyncError(409, 'media_conflict', 'This media id holds another file')
    }
    return file.id
  }
  return Object.keys(index.media).find((id) => index.media[id].hash === file.hash) ?? null
}

function refuseDeleted(index: MediaIndex, file: MediaUploadRequest) {
  if (file.id && index.deleted[file.id]) {
    throw new SyncError(410, 'media_deleted', 'This file was deleted from the gallery')
  }
}

function refuseOverQuota(index: MediaIndex, file: MediaUploadRequest, limits: MediaLimits) {
  const usedBytes = mediaUsage(index)
  const charged = isListed(index, file.hash) || index.pending[file.hash] !== undefined
  if (!charged && usedBytes + file.size > limits.maxBytes) {
    throw new SyncError(413, 'quota_exceeded', "The church's storage is full", {
      usedBytes,
      quotaBytes: limits.maxBytes,
    })
  }
}

/** A new upload beyond the church's limit of unlisted ones is refused (429). */
function refuseTooManyPending(index: MediaIndex, file: MediaUploadRequest) {
  const pending = Object.keys(index.pending)
  if (!pending.includes(file.hash) && pending.length >= MAX_PENDING_UPLOADS) {
    throw new SyncError(429, 'too_many_uploads', 'Too many uploads in progress; try again later')
  }
}

const isListed = (index: MediaIndex, hash: string) =>
  Object.values(index.media).some((entry) => entry.hash === hash)

/**
 * Whether the file is in the bucket. A new object (no id lists its hash
 * yet) must start like its type's files, or it is deleted and refused; a
 * listed one is never deleted here. Either way it is this file: the
 * length and type it was stored with are the ones sent.
 */
async function checkStored(
  store: SyncStore,
  prefix: string,
  key: string,
  file: MediaUploadRequest,
  listed: boolean
): Promise<boolean> {
  const head = await store.bucket.head(key)
  if (!head) return false
  if (!listed) {
    const start = await store.bucket.readStart(key, SNIFF_BYTES)
    if (!start || !sniffMediaType(head.type, start)) {
      await store.bucket.delete(key)
      await updateMediaIndex(store.bucket, prefix, (index) => {
        delete index.pending[file.hash]
      })
      throw new SyncError(415, 'unsupported_type', 'The file is not the type it claims')
    }
  }
  if (head.size !== file.size || head.type !== file.type) {
    throw new SyncError(409, 'media_conflict', 'This file is stored with another size or type')
  }
  return true
}

/**
 * Puts one file in the church's media (`<prefix>/media/<sha256>`, listed in
 * media/index.json): already there, it is listed at once (each content
 * once); otherwise the caller gets a presigned upload and calls again,
 * when the stored object is checked and listed. The key comes from the
 * caller's church only. The church PC lists its files under its own ids;
 * any other device's file gets a new one.
 */
export async function putMediaItem(
  store: SyncStore,
  state: ChurchState,
  who: SyncCaller,
  file: MediaUploadRequest,
  limits: MediaLimits
): Promise<PutMediaResult> {
  if (file.id && !who.isServer) {
    throw new SyncError(400, 'invalid_request', 'Only the church PC names its media')
  }
  const mediaType = checkedType(file, limits)
  const prefix = churchPrefix(state.id, state.pathSecret)
  const key = mediaKey(prefix, file.hash)
  const { index } = await readMediaIndex(store.bucket, prefix)
  refuseDeleted(index, file)
  const known = listedId(index, file)
  const stored = await checkStored(store, prefix, key, file, isListed(index, file.hash))
  if (known && stored) return { media: { id: known, ...index.media[known] } }
  refuseOverQuota(index, file, limits)
  if (!stored) {
    await updateMediaIndex(store.bucket, prefix, (latest) => {
      refuseDeleted(latest, file)
      refuseOverQuota(latest, file, limits)
      refuseTooManyPending(latest, file)
      latest.pending[file.hash] = {
        size: file.size,
        expiresAt: Math.floor(Date.now() / 1000) + UPLOAD_TTL_SECONDS,
      }
    })
    return { upload: await presignMediaUpload(store.bucket, prefix, file) }
  }

  const { result } = await updateMediaIndex(store.bucket, prefix, (latest) => {
    refuseDeleted(latest, file)
    const id = listedId(latest, file)
    if (id) return { id, ...latest.media[id] }
    refuseOverQuota(latest, file, limits)
    delete latest.pending[file.hash]
    const entry: MediaEntry = {
      hash: file.hash,
      size: file.size,
      type: file.type,
      createdAt: Math.floor(Date.now() / 1000),
    }
    const newId = file.id ?? `${crypto.randomUUID()}.${mediaType.extension}`
    latest.media[newId] = entry
    return { id: newId, ...entry }
  })
  return { media: result }
}
