import type { ChangeNotice } from './committedChanges'

/** The newest write heard of that no cycle has started from yet. */
let noticed: ChangeNotice | null = null

/** Keeps the newer of `notice` and the one already waiting. */
export function noteChanges(notice: ChangeNotice): void {
  if (!noticed || notice.seq > noticed.seq) noticed = notice
}

export const hasNoticedChanges = () => noticed !== null

/**
 * The write a cycle starting now catches up to (fetchRemoteChanges reads
 * just its segment when it directly follows this device's seq). Taken once.
 */
export function takeChangeNotice(): ChangeNotice | null {
  const notice = noticed
  noticed = null
  return notice
}
