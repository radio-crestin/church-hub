import type { ChangeNotice } from './committedChanges'
import type { NoticeSource } from './heardNotices'

/** The newest write heard of that no cycle has started from yet. */
let noticed: (ChangeNotice & { from: NoticeSource }) | null = null

/**
 * Keeps the newer of `notice` and the one already waiting; for the same
 * write, the backend's word over a peer's.
 */
export function noteChanges(notice: ChangeNotice, from: NoticeSource): void {
  const newer = !noticed || notice.seq > noticed.seq
  const surer =
    noticed?.seq === notice.seq && from === 'backend' && noticed.from === 'peer'
  if (newer || surer) noticed = { ...notice, from }
}

export const hasNoticedChanges = () => noticed !== null

/**
 * The write a cycle starting now catches up to (fetchRemoteChanges reads
 * just its segment when it directly follows this device's seq). Taken once.
 */
export function takeChangeNotice(): ChangeNotice | null {
  if (!noticed) return null
  const { from: _from, ...notice } = noticed
  noticed = null
  return notice
}
