import { liveServiceReason } from './liveServiceReason'
import { MixingConflictError } from '../../console/mixingErrors'

/**
 * Refuses `what` while a service is live (streamed or recorded), unless the
 * user confirmed it anyway (`allowWhileLive`).
 */
export async function refuseDuringService(
  what: string,
  allowWhileLive: boolean,
): Promise<void> {
  if (allowWhileLive) return
  const reason = await liveServiceReason()
  if (!reason) return
  throw new MixingConflictError(
    `${reason}: ${what} would be heard or change the mix during the service. Do it before or after the service, or pass allowWhileLive: true once the user confirms.`,
  )
}
