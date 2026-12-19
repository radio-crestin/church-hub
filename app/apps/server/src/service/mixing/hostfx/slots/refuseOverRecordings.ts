import { MixingConflictError } from '../../console/mixingErrors'
import { englishText } from '../../planText/englishText'
import { text } from '../../planText/planText'
import { claimedAddresses } from '../../routing/claimedAddresses'
import { recordingClaims } from '../../routing/recordingClaims'
import type { RoutingSnapshot } from '../../routing/types'

/**
 * Refuses Host FX writes (a latency ping's loop, a removed slot's values put
 * back) to routing Recordings holds now: the sends a running recording
 * records, the returns the playback plays into, and routing either changed
 * and has yet to put back. A recording during the service is never changed
 * under it; the refusal names it (409 `data.text`).
 */
export function refuseOverRecordings(
  consoleId: string,
  snapshot: RoutingSnapshot,
  addresses: string[],
): void {
  const held = claimedAddresses(
    recordingClaims(consoleId, snapshot),
    snapshot.kind,
  )
  const hit = addresses.filter((address) => held.has(address))
  const holder = hit.map((address) => held.get(address)).find(Boolean)
  if (!holder) return
  const list = hit.join(', ')
  throw new MixingConflictError(
    `${englishText(holder)} uses ${list}: Host FX leaves it as it is until that stops.`,
    text('busy.recordingHolds', { holder, list }),
  )
}
