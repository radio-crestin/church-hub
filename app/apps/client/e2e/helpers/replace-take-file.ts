import { rmSync, writeFileSync } from 'node:fs'

/**
 * Puts other audio in place of a take's track, right after its stop. The audio process still syncs and closes its own
 * files then (`record.finished`), and would write its header into this one: so the old file goes first, and the new
 * one is a file of its own. Windows lets go of an open file only once it is closed, so there it tries again until then.
 */
export function replaceTakeFile(file: string, audio: Uint8Array): void {
  // Node tries again only in a recursive removal.
  rmSync(file, { recursive: true, maxRetries: 100, retryDelay: 100 })
  writeFileSync(file, audio)
}
