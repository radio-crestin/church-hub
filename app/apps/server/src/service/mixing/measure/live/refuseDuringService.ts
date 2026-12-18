import { liveServiceReason } from './liveServiceReason'
import { MixingConflictError } from '../../console/mixingErrors'

/**
 * Refuses `what` while a service is live (streamed or recorded), unless the
 * user confirmed it anyway (`allowWhileLive`). `null`: never while live (a
 * test signal, a ring-out), so no override is offered.
 */
export async function refuseDuringService(
  what: string,
  allowWhileLive: boolean | null,
): Promise<void> {
  if (allowWhileLive) return
  const reason = await liveServiceReason()
  if (!reason) return
  const override =
    allowWhileLive === null
      ? ''
      : ', or pass allowWhileLive: true once the user confirms'
  throw new MixingConflictError(
    `${reason}: ${what} would be heard or change the mix during the service. Do it before or after the service${override}.`,
  )
}
