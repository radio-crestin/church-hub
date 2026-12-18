import { activeRingOut } from './activeRingOut'
import type { RingOutRecord } from './types'

/** Stops the running ring-out (the gain goes back to where it started) and waits for it to settle; null when none runs. */
export async function stopRingOut(): Promise<RingOutRecord | null> {
  const run = activeRingOut()
  if (!run) return null
  run.controller.abort('stopped')
  return run.done
}
