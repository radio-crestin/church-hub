import { randomUUID } from 'node:crypto'

import type { SongHostFxSlot } from './types'

/** Recalls kept to undo, newest last; the oldest goes past this. */
const KEPT = 20

/** What a song recall replaced: each slot's chain before it, to set back. */
export interface RecallUndo {
  consoleId: string
  song: string
  before: SongHostFxSlot[]
}

const undos = new Map<string, RecallUndo>()

/** Keeps what a recall replaced; its undo id. Kept until the server stops (chains aren't console changes, so not in the change log). */
export function keepRecallUndo(undo: RecallUndo): string {
  const id = randomUUID()
  undos.set(id, undo)
  for (const old of undos.keys()) {
    if (undos.size <= KEPT) break
    undos.delete(old)
  }
  return id
}

/**
 * Takes what a recall on `consoleId` replaced, once: null when unknown, undone
 * already or another console's (kept then, for when that console is back).
 */
export function takeRecallUndo(
  id: string,
  consoleId: string,
): RecallUndo | null {
  const undo = undos.get(id)
  if (!undo || undo.consoleId !== consoleId) return null
  undos.delete(id)
  return undo
}
