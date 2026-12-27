import type { MixerRef } from '../../../mixing/mixers/types'
import type { MixValue } from '../../../mixing/types'

export interface RunningTry {
  mixer: MixerRef
  /** What the try set, and what the mixer had. */
  set: MixValue[]
  before: MixValue[]
  userId: number | null
  /** When it goes back by itself (Unix ms). */
  endsAt: number
  timer: ReturnType<typeof setTimeout>
}

let running: RunningTry | null = null

/** The automation being tried now: one at a time. */
export const runningTry = () => running

export function setRunningTry(next: RunningTry | null): void {
  if (running) clearTimeout(running.timer)
  running = next
}
