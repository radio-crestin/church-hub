import type { ChangeNotice } from './committedChanges'

/** Who told this device of a write: the backend's stream, or a mesh peer. */
export type NoticeSource = 'backend' | 'peer'

const KEPT = 32

/** A notice as a whole: two that differ in anything are two notices. */
const keyOf = ({ seq, prevSeq, segment }: ChangeNotice) =>
  `${seq}:${prevSeq}:${segment?.key ?? ''}`

/**
 * The notices this device caught up on lately (the same write is told by
 * the backend's stream and by the mesh): one already heard is not caught up
 * on again. Only a notice taken is remembered, never one merely seen, so a
 * peer's wrong notice for a seq never stands in for the right one.
 */
export function createHeardNotices() {
  const heard: string[] = []
  return {
    has: (notice: ChangeNotice) => heard.includes(keyOf(notice)),
    remember(notice: ChangeNotice): void {
      heard.push(keyOf(notice))
      if (heard.length > KEPT) heard.shift()
    },
  }
}
