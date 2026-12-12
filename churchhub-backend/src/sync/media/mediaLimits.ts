import type { Bindings } from '../../types'
import type { MediaKind } from './mediaTypes'

const MIB = 1024 ** 2
const DEFAULT_MAX_BYTES = 2048 * MIB
const DEFAULT_MAX_FILE_BYTES = 512 * MIB
/** An image is never larger than this (the app's own upload limit). */
const MAX_IMAGE_BYTES = 50 * MIB

export interface MediaLimits {
  /** The church's storage: each content counted once. */
  maxBytes: number
  /** One file (a video; images stop at 50 MiB). */
  maxFileBytes: number
}

export function mediaLimits(env: Bindings): MediaLimits {
  return {
    maxBytes: Number(env.SYNC_MEDIA_MAX_BYTES) || DEFAULT_MAX_BYTES,
    maxFileBytes: Number(env.SYNC_MEDIA_MAX_FILE_BYTES) || DEFAULT_MAX_FILE_BYTES,
  }
}

/** The largest file of `kind` the church may store. */
export function maxFileBytes(kind: MediaKind, limits: MediaLimits): number {
  return kind === 'image' ? Math.min(MAX_IMAGE_BYTES, limits.maxFileBytes) : limits.maxFileBytes
}
