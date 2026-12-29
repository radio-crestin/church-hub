import type { InterruptedState } from './types'
import { LIVE_STATE_MAX_AGE_MS } from '../live-sync/shouldAdoptLive'
import { toPresentationState } from '../presentation/presentation-state'
import { readPresentationRow } from '../presentation/state/presentationRow'
import {
  type PresentationRow,
  readStoredRow,
  storeRow,
} from '../presentation/state/storedRow'

/**
 * The slide a service was interrupted at, or null: until something is shown
 * again, nothing goes on the screens by itself. Like what the screens show, it
 * lives in memory, and the database keeps it for the next start.
 */
let interrupted: PresentationRow | null = null

/** The row's slide, unless it is older than a service or ended with the app. */
function slideOf(row: PresentationRow | null): InterruptedState | null {
  if (!row || Date.now() - row.updatedAt > LIVE_STATE_MAX_AGE_MS) return null
  const state = toPresentationState(row)
  const content = state.temporaryContent
  // A shared screen ended with the app that shared it, a web page with the app
  // that held it open.
  if (!content || ['screen_share', 'web_page'].includes(content.type)) {
    return null
  }
  return { ...state, temporaryContent: content }
}

/**
 * As the server starts, before the screens are cleared: what they still show
 * was never closed, so it is kept. With nothing on them, a slide kept by the
 * start before, with nothing shown since, goes on waiting. It is saved together
 * with the cleared screens: a crash in between finds them as they were.
 */
export function keepInterruptedSlide(): void {
  interrupted =
    [readPresentationRow(), readStoredRow(2)].find((row) => slideOf(row)) ??
    null
  saveInterruptedSlide()
}

export function isInterruptedSlideWaiting(): boolean {
  return interrupted !== null
}

export function readInterruptedState(): InterruptedState | null {
  return slideOf(interrupted)
}

export function forgetInterruptedSlide(): void {
  interrupted = null
  saveInterruptedSlide()
}

/** Saves which slide waits: also after another database took its place. */
export function saveInterruptedSlide(): void {
  storeRow(2, interrupted)
}
