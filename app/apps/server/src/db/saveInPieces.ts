import { saveInBackground } from './writeTurns'
import { yieldToRequests } from '../utils/requestPriority'

/** Few enough rows that the slides never notice the save. */
const ROWS_AT_ONCE = 50

/** Saves many rows from the background, some at a time (saveInBackground). */
export async function saveInPieces<T>(
  rows: T[],
  write: (piece: T[]) => void,
): Promise<void> {
  for (let start = 0; start < rows.length; start += ROWS_AT_ONCE) {
    const piece = rows.slice(start, start + ROWS_AT_ONCE)
    await saveInBackground(() => write(piece))
    await yieldToRequests()
  }
}
