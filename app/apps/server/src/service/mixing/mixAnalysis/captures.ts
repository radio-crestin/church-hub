import type { Capture } from './types'
import { MixingNotFoundError } from '../console/mixingErrors'

/** Captures kept: the newest ones, their files with them (pruneCaptures). */
export const MAX_CAPTURES = 10

/** This server's captures, oldest first. */
const captures = new Map<string, Capture>()

export function rememberCapture(capture: Capture): void {
  captures.set(capture.id, capture)
  for (const id of [...captures.keys()].slice(0, -MAX_CAPTURES)) {
    captures.delete(id)
  }
}

export function getCapture(id: string): Capture {
  const capture = captures.get(id)
  if (!capture) {
    throw new MixingNotFoundError(
      `No capture ${id}: only the last ${MAX_CAPTURES} are kept, and none from before Church Hub restarted. Take one with audio_capture.`,
    )
  }
  return capture
}

/** The ids kept, for pruning their folders. */
export function captureIds(): Set<string> {
  return new Set(captures.keys())
}
