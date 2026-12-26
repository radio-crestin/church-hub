import { toLiveContent } from '../live-events/toLiveContent'
import type { PresentationState } from '../presentation/types'

/** When the slide the last run left on the screens went up; null for none. */
let shownAt: number | null = null

/** Read as the app starts, before the screens are cleared. */
export function noteScreensBeforeStart(state: PresentationState): void {
  shownAt = toLiveContent(state).visible ? state.updatedAt : null
}

/** Whether the app stopped with a slide put up since then still on the screens. */
export function stoppedWhileShowing(since: number): boolean {
  return shownAt !== null && shownAt >= since
}
