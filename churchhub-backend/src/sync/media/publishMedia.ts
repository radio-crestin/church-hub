import type { MediaItem } from './parseMediaItems'
import { churchPrefix } from '../churchPrefix'
import type { ChurchState, SyncStore } from '../state/ChurchState'
import type { MediaIndex } from './mediaIndex'
import type { MediaLimits } from './mediaLimits'
import { mediaUsage } from './mediaUsage'
import { type MediaUpload, presignMediaUpload, UPLOAD_TTL_SECONDS } from './presignMediaUpload'
import { updateMediaIndex } from './updateMediaIndex'

/** A file the church may not keep in the bucket, and why. */
export interface SkippedMedia {
  id: string
  reason: 'file_too_large' | 'church_limit'
}

export interface PublishMediaResult {
  /** The PC's files readers find now (in the index). */
  available: number
  /** Files to upload: PUT each, then publish again to list them. */
  uploads: MediaUpload[]
  skipped: SkippedMedia[]
}

/** The same content listed or pending with another size or type. */
function knownOtherwise(index: MediaIndex, item: MediaItem): boolean {
  const known = [
    ...Object.values(index.media).filter((entry) => entry.hash === item.hash),
    ...(index.pending[item.hash] ? [index.pending[item.hash]] : []),
  ]
  return known.some((entry) => entry.size !== item.size || entry.type !== item.type)
}

/** What fits the church's limits, after what it keeps already, in the order sent. */
function withinLimits(index: MediaIndex, items: MediaItem[], limits: MediaLimits) {
  const kept: MediaItem[] = []
  const skipped: SkippedMedia[] = []
  const counted = new Set([
    ...Object.values(index.media).map((entry) => entry.hash),
    ...Object.keys(index.pending),
  ])
  let total = mediaUsage(index)
  for (const item of items) {
    // A hash is one file: another size or type for it never rides on its charge.
    if (knownOtherwise(index, item)) continue
    if (item.size > limits.maxFileBytes) {
      skipped.push({ id: item.id, reason: 'file_too_large' })
      continue
    }
    const added = counted.has(item.hash) ? 0 : item.size
    if (total + added > limits.maxBytes) {
      skipped.push({ id: item.id, reason: 'church_limit' })
      continue
    }
    total += added
    counted.add(item.hash)
    kept.push(item)
  }
  return { kept, skipped }
}

/**
 * The media a church PC from before uploads were kept in the bucket
 * publishes (what its synced data references, after each sync). Files
 * already there are listed in media/index.json; missing ones get a
 * presigned upload. It only adds: what others uploaded, and ids deleted
 * from the gallery, stay as they are (putMediaItem, deleteMediaItem).
 */
export async function publishMedia(
  store: SyncStore,
  state: ChurchState,
  items: MediaItem[],
  limits: MediaLimits
): Promise<PublishMediaResult> {
  const prefix = churchPrefix(state.id, state.pathSecret)
  const stored = new Set(
    (await store.bucket.list(`${prefix}/media/`)).map((key) => key.slice(`${prefix}/media/`.length))
  )
  const { result } = await updateMediaIndex(store.bucket, prefix, (index) => {
    const { kept, skipped } = withinLimits(index, items, limits)
    const missing = new Map<string, MediaItem>()
    let available = 0
    for (const item of kept) {
      if (index.deleted[item.id]) continue
      if (!stored.has(item.hash)) {
        missing.set(item.hash, item)
        // Counted against the church's storage until listed or gone.
        index.pending[item.hash] = {
          size: item.size,
          type: item.type,
          expiresAt: Math.floor(Date.now() / 1000) + UPLOAD_TTL_SECONDS,
        }
        continue
      }
      delete index.pending[item.hash]
      index.media[item.id] ??= {
        hash: item.hash,
        size: item.size,
        type: item.type,
        createdAt: Math.floor(Date.now() / 1000),
      }
      available++
    }
    return { available, missing: [...missing.values()], skipped }
  })
  const uploads = await Promise.all(
    result.missing.map((item) => presignMediaUpload(store.bucket, prefix, item))
  )
  return { available: result.available, uploads, skipped: result.skipped }
}

