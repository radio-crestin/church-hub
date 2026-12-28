import type { ObsProblem } from '../types'

/** This many breaks this close together: the connection does not hold. */
const DROPS = 3
const DROPS_WITHIN_MS = 2 * 60_000

let refused = false
let drops: number[] = []

/** libsrt turning a caller away: no passphrase, or not the ingest key. */
const isRefusal = (line: string) =>
  /SRT\.cn: .*rejecting (connection )?per enforced encryption/.test(line)

/** A relay starts: what an earlier one met is over. */
export function resetRelayProblem(): void {
  refused = false
  drops = []
}

/** A line of the relay's FFmpeg: it may say a caller was turned away. */
export function readRelayLine(line: string): void {
  if (isRefusal(line)) refused = true
}

/** OBS got in: its key is right. */
export function onRelayConnected(): void {
  refused = false
}

/** OBS's connection ended while the livestream goes on. */
export function onRelayDropped(): void {
  drops = [...drops, Date.now()].slice(-DROPS)
}

/** Why OBS's stream does not come in, or does not hold; null: nothing seen. */
export function relayProblem(): ObsProblem | null {
  if (refused) return { kind: 'obs', reason: 'wrong-key' }
  const recent = drops.filter((at) => Date.now() - at < DROPS_WITHIN_MS)
  if (recent.length === DROPS) {
    return { kind: 'obs', reason: 'keeps-dropping' }
  }
  return null
}
