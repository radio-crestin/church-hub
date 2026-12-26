import type { LiveState } from './types'

/** Clocks this close are the same: the rest is the state's way here. */
const SAME_CLOCK_MS = 2_000

/** The backend's clock: as it took the state, and as it answered. */
interface BackendTimes {
  updatedAt: number | null
  now?: number
}

/**
 * Another device's state with its countdown in this device's clock, so both
 * show the same time left whatever their clocks say. `sentAt` is the sender's
 * clock: read against this one for a state that just arrived, through the
 * backend's for one it kept (`kept`).
 */
export function inOwnClock(
  { sentAt, ...state }: LiveState,
  kept?: BackendTimes,
): LiveState {
  const content = state.temporaryContent
  if (!sentAt || !content?.countdown) return state
  const now = Date.now()
  const ahead = kept?.updatedAt
    ? kept.updatedAt - sentAt + now - (kept.now ?? now)
    : now - sentAt
  if (Math.abs(ahead) < SAME_CLOCK_MS) return state
  const { countdown } = content
  return {
    ...state,
    temporaryContent: {
      ...content,
      countdown: { ...countdown, endsAt: countdown.endsAt + ahead },
    },
  }
}

/** The state as it leaves this device: with its clock, when that matters. */
export function withOwnClock(state: LiveState): LiveState {
  return state.temporaryContent?.countdown
    ? { ...state, sentAt: Date.now() }
    : state
}
