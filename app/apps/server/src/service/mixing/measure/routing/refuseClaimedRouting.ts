import { MixingConflictError } from '../../console/mixingErrors'
import { slotContext } from '../../hostfx/slots/slotContext'
import { monitorClaims } from '../../monitor/routing/monitorClaims'
import { refuseOverRecordings } from '../../routing/refuseOverRecordings'
import type { MixParamValue } from '../../types'

/** A console value as the routing claims keep it: a switch as ON or OFF. */
const claimValue = (value: MixParamValue) =>
  typeof value === 'boolean' ? (value ? 'ON' : 'OFF') : String(value)

/**
 * Refuses a measurement's or a capture setup's console values while a
 * recording or the playback runs on this console, or when they touch routing
 * one of them has yet to put back (refuseOverRecordings), and when a Host FX
 * slot or a monitor routing on this console needs one of them set otherwise
 * (the USB card block or send it hears, a channel's USB return): writing it
 * would break that routing, and putting either back would undo the other's.
 * The solo loop is guarded on every write already (applyTracked).
 */
export function refuseClaimedRouting(
  consoleId: string,
  steps: { address: string; value: MixParamValue }[],
): void {
  refuseOverRecordings(
    consoleId,
    steps.map((step) => step.address),
  )
  const claims =
    slotContext(consoleId, '', monitorClaims(consoleId)).otherSlots ?? []
  const clashes = claims.flatMap((claim) =>
    steps.flatMap((step) => {
      const theirs = claim.requires[step.address]
      return theirs !== undefined && String(theirs) !== claimValue(step.value)
        ? [`${step.address} (${claim.name} needs ${theirs})`]
        : []
    }),
  )
  if (clashes.length > 0) {
    throw new MixingConflictError(
      `This would break routing in use: ${clashes.join(', ')}. Remove that routing first, or use another input or channel.`,
    )
  }
}
