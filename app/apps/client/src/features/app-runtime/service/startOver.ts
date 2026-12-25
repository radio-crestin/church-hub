import { keepPlace } from './keepPlace'
import { untilNothingUnsaved } from './unsavedText'

/** Set while the page starts over because the church computer answers. */
const MOVING_KEY = 'church-hub-moving-to-pc'

/** Starts the page again without the church computer, where the user is. */
export function startOverWithoutPc(): void {
  keepPlace()
  window.location.reload()
}

/** Starts the page again on the church computer, given longer to answer. */
export function startAgainOnPc(): void {
  sessionStorage.setItem(MOVING_KEY, '1')
  keepPlace()
  window.location.reload()
}

/**
 * Starts the page again on the church computer, which answers now, where
 * the user is: once they saved what they wrote here, and `sendUnsent` sent
 * it. False: something can't be sent yet, so the page stays.
 */
export async function startOverOnPc(
  sendUnsent: () => Promise<boolean>,
): Promise<boolean> {
  await untilNothingUnsaved()
  if (!(await sendUnsent())) return false
  startAgainOnPc()
  return true
}

/** Whether this start waits longer for the church computer (startAgainOnPc). */
export function takeMoveToChurchPc(): boolean {
  const moving = sessionStorage.getItem(MOVING_KEY) !== null
  sessionStorage.removeItem(MOVING_KEY)
  return moving
}
