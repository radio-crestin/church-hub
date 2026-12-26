import { type PresentationRow, readStoredRow, storeRow } from './storedRow'

const NOTHING_PRESENTED: PresentationRow = {
  isPresenting: false,
  isHidden: false,
  currentSongSlideId: null,
  lastSongSlideId: null,
  temporaryContent: null,
  slideHighlights: null,
  updatedAt: 0,
}

/** What the screens show, once read (null: nothing was ever presented). */
let row: PresentationRow | null | undefined

/**
 * What the screens show. It lives in memory, and the database only keeps it
 * for the next start: a slide changes at once, whatever else is writing.
 */
export function readPresentationRow(): PresentationRow | null {
  if (row === undefined) row = readStoredRow(1)
  return row
}

/** Changes what the screens show, now, and has it saved (storeRow). */
export function changePresentationRow(change: Partial<PresentationRow>): void {
  row = { ...(readPresentationRow() ?? NOTHING_PRESENTED), ...change }
  savePresentationRow()
}

/** Saves what the screens show: also after another database took its place. */
export function savePresentationRow(): void {
  if (row) storeRow(1, row)
}
