import type { LivestreamSocketState } from './types'

/**
 * The stream's state as the app's one socket last heard it, shared by every
 * component that shows or starts the stream.
 */
let state: LivestreamSocketState = {
  livestreamStatus: null,
  streamStartProgress: null,
  youtubeVideoStatus: null,
}
const listeners = new Set<() => void>()

export function readLivestreamSocketState(): LivestreamSocketState {
  return state
}

export function updateLivestreamSocketState(
  change: Partial<LivestreamSocketState>,
): void {
  state = { ...state, ...change }
  for (const listener of listeners) listener()
}

export function subscribeLivestreamSocketState(
  listener: () => void,
): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
