import type { ChatKeyBundle } from '@church-hub/chat-crypto'

/**
 * A PC's keys that share no generation with this device's (it was
 * reinstalled, or isn't the church's PC), waiting for the user to take
 * them. In this page's memory only.
 */
let unproven: ChatKeyBundle | null = null
const listeners = new Set<() => void>()

export function readUnprovenChatKeys(): ChatKeyBundle | null {
  return unproven
}

/** Holds a bundle for the user to take (null: none waits). */
export function holdUnprovenChatKeys(bundle: ChatKeyBundle | null): void {
  unproven = bundle
  for (const listener of listeners) listener()
}

/** Calls back when the bundle waiting changes, for useSyncExternalStore. */
export function subscribeUnprovenChatKeys(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
