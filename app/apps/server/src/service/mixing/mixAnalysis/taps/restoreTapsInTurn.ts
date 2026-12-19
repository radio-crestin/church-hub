import { LISTENING_OWNER } from './listeningOwner'
import { releaseRouting } from '../../routing/releaseRouting'
import { restoreRouting } from '../../routing/restoreRouting'
import type { RoutingWrite } from '../../routing/types'
import type { MixWriter } from '../../tools/types'

/**
 * Puts back what the capture changed (its restore point, as one change-log group) and frees the console's routing,
 * inside the turns its caller holds. What the console didn't take stays in the restore point (usb_routing_restore,
 * the banner in Mixing › Recordings); the console's routing is freed either way.
 */
export async function restoreTapsInTurn(writer: MixWriter): Promise<{
  restored: RoutingWrite[]
  complete: boolean
}> {
  try {
    return await restoreRouting(writer, LISTENING_OWNER)
  } finally {
    releaseRouting(LISTENING_OWNER)
  }
}
