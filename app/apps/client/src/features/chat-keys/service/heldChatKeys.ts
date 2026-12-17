import type { ChatKeyBundle } from '@church-hub/chat-crypto'

/**
 * Keys a link brought, waiting for proof that the same link was accepted:
 * `token`, the user token it signed in with (a scanned pairing code), or
 * none, for an invite whose join proves it (keepChatKeysOfJoin).
 */
export interface HeldChatKeys {
  bundle: ChatKeyBundle
  token: string | null
}

let held: HeldChatKeys | null = null

/** Holds a link's keys in this page's memory only, never in storage. */
export function holdChatKeys(keys: HeldChatKeys): void {
  held = keys
}

/**
 * The keys held, given up if `proven` accepts them (each is kept once at
 * most); null, and still held, otherwise.
 */
export function takeHeldChatKeys(
  proven: (keys: HeldChatKeys) => boolean,
): HeldChatKeys | null {
  if (!held || !proven(held)) return null
  const taken = held
  held = null
  return taken
}
