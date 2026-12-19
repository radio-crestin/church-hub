import type { RingOutEvent, RingOutNotch } from './types'

/** The notches a run has put in so far: each EQ band's last one (a deepened notch replaces itself). */
export function notchesSoFar(events: RingOutEvent[]): RingOutNotch[] {
  const byBand = new Map<string, RingOutNotch>()
  for (const event of events) {
    if (event.kind !== 'ring') continue
    byBand.set(String(event.notch.band ?? event.notch.hz), event.notch)
  }
  return [...byBand.values()]
}
