import type { ObjectRef } from './objectRef'

/**
 * A write the sync service just committed to a church's change log: the
 * seq it took, the seq before it, and the log segment it wrote (null when
 * the church's path moved: read everything again).
 */
export interface ChangeNotice {
  seq: number
  prevSeq: number
  segment: ObjectRef | null
}

type Listener = (notice: ChangeNotice) => void

const listeners = new Set<Listener>()

/** Hears each write this device commits (pushChanges), to tell its peers. */
export function onChangesCommitted(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function announceChangesCommitted(notice: ChangeNotice): void {
  for (const listener of listeners) listener(notice)
}
