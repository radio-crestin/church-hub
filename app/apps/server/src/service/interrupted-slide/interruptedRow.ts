import { eq } from 'drizzle-orm'

import type { InterruptedState } from './types'
import { getDatabase } from '../../db'
import { presentationState } from '../../db/schema'
import { LIVE_STATE_MAX_AGE_MS } from '../live-sync/shouldAdoptLive'
import { toPresentationState } from '../presentation/presentation-state'

/** Row 1 is what the screens show; the interrupted slide is kept beside it. */
const LIVE_ROW = 1
const INTERRUPTED_ROW = 2

/**
 * Whether a slide waits, so a slide change asks the memory, never the
 * database. Set at boot (keepInterruptedSlide).
 */
let waiting = false

/** The row's slide, unless it is older than a service or can't be put back. */
function readSlide(id: number): InterruptedState | null {
  const row = getDatabase()
    .select()
    .from(presentationState)
    .where(eq(presentationState.id, id))
    .get()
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
 * start before, which nobody answered, goes on waiting.
 */
export function keepInterruptedSlide(): void {
  if (readSlide(LIVE_ROW)) {
    forgetInterruptedSlide()
    getDatabase()
      .update(presentationState)
      .set({ id: INTERRUPTED_ROW })
      .where(eq(presentationState.id, LIVE_ROW))
      .run()
  }
  waiting = readSlide(INTERRUPTED_ROW) !== null
  if (!waiting) forgetInterruptedSlide()
}

export function isInterruptedSlideWaiting(): boolean {
  return waiting
}

export function readInterruptedState(): InterruptedState | null {
  return waiting ? readSlide(INTERRUPTED_ROW) : null
}

export function forgetInterruptedSlide(): void {
  waiting = false
  getDatabase()
    .delete(presentationState)
    .where(eq(presentationState.id, INTERRUPTED_ROW))
    .run()
}
