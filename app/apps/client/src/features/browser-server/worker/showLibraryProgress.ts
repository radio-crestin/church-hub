import { broadcastLibraryProgress } from '../../../../../server/src/websocket'

/**
 * How often the pages read again what a library filling in committed so
 * far: its slices go in as they come, and a songs list still at its first
 * page fills in with them (saying more are on their way), not all at the end.
 */
const SHOW_PROGRESS_MS = 4_000

/** Tells the pages, every few seconds, that more of the library is in; the stop. */
export function showLibraryProgress(): () => void {
  const progress = setInterval(broadcastLibraryProgress, SHOW_PROGRESS_MS)
  return () => clearInterval(progress)
}
