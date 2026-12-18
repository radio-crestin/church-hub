import type { RingOutProgress, RingOutRecord } from './types'

export interface ActiveRingOut {
  record: RingOutRecord
  progress: RingOutProgress
  controller: AbortController
  /** Settles with the record once the gain is back where it ends and the run is kept. */
  done: Promise<RingOutRecord>
}

/** The one ring-out this server runs now (one at a time: two would raise into each other's loop). */
let active: ActiveRingOut | null = null

export const activeRingOut = (): ActiveRingOut | null => active

export function holdRingOut(run: ActiveRingOut): void {
  active = run
}

export function releaseRingOut(run: ActiveRingOut): void {
  if (active === run) active = null
}
