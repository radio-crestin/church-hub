import type { MediaItem } from './parseMediaItems'
import { churchPrefix } from '../churchPrefix'
import type { ChurchState, SyncStore } from '../state/ChurchState'
import { type MediaIndex, mediaKey } from './mediaIndex'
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

type Content = { size: number; type: string }

/** Each content the church keeps or awaits (listed, pending), by hash. */
function knownContents(index: MediaIndex): Map<string, Content> {
  const known = new Map<string, Content>()
  for (const { hash, size, type } of Object.values(index.media)) known.set(hash, { size, type })
  for (const [hash, { size, type }] of Object.entries(index.pending)) {
    if (!known.has(hash)) known.set(hash, { size, type })
  }
  return known
}

/** What fits the church's limits, after what it keeps already, in the order sent. */
function withinLimits(index: MediaIndex, items: MediaItem[], limits: MediaLimits) {
  const kept: MediaItem[] = []
  const skipped: SkippedMedia[] = []
  // A hash is one file: the first size and type it is known with (the
  // index's, else the batch's first) stand, and an item that says otherwise
  // is left out, never charged as that file nor overwriting it.
  const contents = knownContents(index)
  const counted = new Set(contents.keys())
  let total = mediaUsage(index)
  for (const item of items) {
    const known = contents.get(item.hash)
    if (known && (known.size !== item.size || known.type !== item.type)) continue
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
    contents.set(item.hash, { size: item.size, type: item.type })
    kept.push(item)
  }
  return { kept, skipped }
}

/**
 * The media a church PC from before uploads were kept in the bucket
 * publishes (what its synced data references, after each sync). Files
 * already there are listed in media/index.json; missing ones get a
 * presigned upload, straight to the church's path (its PC knows it). It only adds: what others uploaded, and ids deleted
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
  const { result } = await updateMediaIndex(store.bucket, state, (index) => {
    const { kept, skipped } = withinLimits(index, items, limits)
    const missing = new Map<string, MediaItem>()
    let available = 0
    for (const item of kept) {
      if (index.deleted[item.id]) continue
      if (!stored.has(item.hash)) {
        if (missing.has(item.hash)) continue
        missing.set(item.hash, item)
        // Counted against the church's storage until listed or gone.
        index.pending[item.hash] = {
          size: item.size,
          type: item.type,
          expiresAt: Math.floor(Date.now() / 1000) + UPLOAD_TTL_SECONDS,
        }
        continue
      }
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
    result.missing.map((item) => presignMediaUpload(store.bucket, mediaKey(prefix, item.hash), item)
    )
  )
  return { available: result.available, uploads, skipped: result.skipped }
}

