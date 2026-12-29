import { LAST_MODE_KEY } from '../constants'
import type { SessionMode } from '../conversation/types'

/** How this device last chose to see a session, and so how the next one opens: at first its terminal, or on a touch screen (too narrow for one) its conversation. */
export function lastMode(): SessionMode {
  const last = localStorage.getItem(LAST_MODE_KEY)
  if (last === 'conversation' || last === 'terminal') return last
  return window.matchMedia('(pointer: coarse)').matches
    ? 'conversation'
    : 'terminal'
}
