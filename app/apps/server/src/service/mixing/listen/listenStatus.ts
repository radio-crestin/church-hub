import { currentListen } from './currentListen'
import { listenStatusOf } from './listenStatusOf'
import type { ListenStatus } from './types'

/** What is being listened to now, or null. */
export function listenStatus(): ListenStatus | null {
  const now = currentListen()
  return now && listenStatusOf(now)
}
