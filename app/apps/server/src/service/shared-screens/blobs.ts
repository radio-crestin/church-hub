import { createHash } from 'node:crypto'

import type { BlobRef, Blobs } from './types'
import type { PresentationState } from '../presentation/types'

/**
 * The parts of what is shown worth sending once: a song's slides, a
 * passage's verses (and their second version), a verse list's entries, a
 * deck's slide. Everything else in the state is small.
 */
const LARGE_KEYS = ['slides', 'verses', 'secondaryVerses', 'entries', 'slide']

/** A blob's id: its text's SHA-256, base64url, cut to 32 characters. */
export const blobHash = (text: string) =>
  createHash('sha256').update(text).digest('base64url').slice(0, 32)

/** Keeps `value` as a blob in `blobs`; returns its hash. */
export function addBlob(blobs: Blobs, value: unknown): string {
  const text = JSON.stringify(value)
  const hash = blobHash(text)
  blobs.set(hash, text)
  return hash
}

/** The presentation state with its large parts as blob references. */
export function externalizePresentation(
  state: PresentationState,
  blobs: Blobs,
): PresentationState {
  const content = state.temporaryContent
  if (!content) return state
  const data: Record<string, unknown> = { ...content.data }
  for (const key of LARGE_KEYS) {
    const value = data[key]
    if (value && typeof value === 'object') {
      data[key] = { $blob: addBlob(blobs, value) } satisfies BlobRef
    }
  }
  return {
    ...state,
    // The same content, its large parts referenced: the viewer puts them back.
    temporaryContent: { ...content, data } as unknown as typeof content,
  }
}
