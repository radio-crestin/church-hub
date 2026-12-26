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
 * The slide that waits to be put back, or null. Like what the screens show,
 * it lives in memory, and the database keeps it for the next start: the first
 * slide after a crash ends the offer, and waits for no save.
 */
let interrupted: PresentationRow | null = null

/** The row's slide, unless it is older than a service or can't be put back. */
function slideOf(row: PresentationRow | null): InterruptedState | null {
  if (!row || Date.now() - row.updatedAt > LIVE_STATE_MAX_AGE_MS) return null
  const state = toPresentationState(row)
  const content = state.temporaryContent
  // A shared screen ended with the app that shared it.
  if (!content || content.type === 'screen_share') return null
  return { ...state, temporaryContent: content }
}

/**
 * As the server starts, before the screens are cleared: what they still show
 * was never closed, so it is kept. With nothing on them, a slide kept by the
 * start before, which nobody answered, goes on waiting. It is saved together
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
