import { churchPrefix } from '../churchPrefix'
import type { ChurchState, SyncStore } from '../state/ChurchState'
import { SyncError } from '../SyncError'
import type { SyncCaller } from '../types'
import { BUILT_IN_MEDIA_IDS } from './builtInMedia'
import { type MediaEntry, type MediaIndex, mediaKey, readMediaIndex } from './mediaIndex'
import { type MediaLimits, maxFileBytes } from './mediaLimits'
import { findMediaType, type MediaType } from './mediaTypes'
import { mediaUsage } from './mediaUsage'
import type { MediaUploadRequest } from './parseMediaUpload'
import { type MediaUpload, presignMediaUpload, UPLOAD_TTL_SECONDS } from './presignMediaUpload'
import { stagedMediaKey } from './stagedMediaKey'
import { takeStagedMedia } from './takeStagedMedia'
import { updateMediaIndex } from './updateMediaIndex'
import { verifyListedMedia, verifyNewMedia } from './verifyStoredMedia'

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

/**
 * The same content listed or pending with another size or type is refused
 * (409): a hash is only ever one file, so a larger size never rides on a
 * smaller one's charge.
 */
function refuseMismatch(index: MediaIndex, file: MediaUploadRequest) {
  const known = [
    ...Object.values(index.media).filter((entry) => entry.hash === file.hash),
    ...(index.pending[file.hash] ? [index.pending[file.hash]] : []),
  ]
  if (known.some((entry) => entry.size !== file.size || entry.type !== file.type)) {
    throw new SyncError(409, 'media_conflict', 'This content is known with another size or type')
  }
}

function refuseOverQuota(index: MediaIndex, file: MediaUploadRequest, limits: MediaLimits) {
  refuseMismatch(index, file)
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
  const pending = Object.keys(index.pending).filter((hash) => !isListed(index, hash))
  if (!pending.includes(file.hash) && pending.length >= MAX_PENDING_UPLOADS) {
    throw new SyncError(429, 'too_many_uploads', 'Too many uploads in progress; try again later')
  }
}

const isListed = (index: MediaIndex, hash: string) =>
  Object.values(index.media).some((entry) => entry.hash === hash)

/**
 * Puts one file in the church's media (`<prefix>/media/<sha256>`, listed in
 * media/index.json): already there, it is listed at once (each content
 * once); otherwise the caller gets a presigned upload, to a place of its own
 * that says nothing of the church's path (stagedMediaKey), and calls again,
 * when the object is checked, moved into the media and listed. The key comes
 * from the caller's church only. The church PC lists its files under its own ids;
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
  if (file.id && BUILT_IN_MEDIA_IDS.has(file.id)) {
    throw new SyncError(409, 'built_in_media', 'Built-in files ship with every app')
  }
  const mediaType = checkedType(file, limits)
  const prefix = churchPrefix(state.id, state.pathSecret)
  const key = mediaKey(prefix, file.hash)
  const { index } = await readMediaIndex(store.bucket, prefix)
  refuseDeleted(index, file)
  refuseMismatch(index, file)
  const known = listedId(index, file)
  const stored = isListed(index, file.hash)
    ? await verifyListedMedia(store, key, file)
    : (await takeStagedMedia(store, state, file, key)) ||
      (await verifyNewMedia(store, state, key, file))
  if (known && stored) return { media: { id: known, ...index.media[known] } }
  refuseOverQuota(index, file, limits)
  if (!stored) {
    await updateMediaIndex(store.bucket, state, (latest) => {
      refuseDeleted(latest, file)
      refuseOverQuota(latest, file, limits)
      refuseTooManyPending(latest, file)
      latest.pending[file.hash] = {
        size: file.size,
        type: file.type,
        expiresAt: Math.floor(Date.now() / 1000) + UPLOAD_TTL_SECONDS,
      }
    })
    const staged = stagedMediaKey(state.id, file.hash)
    return { upload: await presignMediaUpload(store.bucket, staged, file) }
  }

  const { result } = await updateMediaIndex(store.bucket, state, (latest) => {
    refuseDeleted(latest, file)
    const id = listedId(latest, file)
    if (id) return { id, ...latest.media[id] }
    refuseOverQuota(latest, file, limits)
    const entry: MediaEntry = {
      hash: file.hash,
      size: file.size,
      type: file.type,
      createdAt: Math.floor(Date.now() / 1000),
      ...(file.name && { name: file.name }),
    }
    const newId = file.id ?? `${crypto.randomUUID()}.${mediaType.extension}`
    latest.media[newId] = entry
    return { id: newId, ...entry }
  })
  return { media: result }
}
