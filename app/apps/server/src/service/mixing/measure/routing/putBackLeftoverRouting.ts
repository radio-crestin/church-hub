import { restorePendingRouting } from './restorePendingRouting'
import { mixingLogger } from '../../logger'

/**
 * Before a recording or the playback: puts back a test routing an interrupted measurement left on the console, so it
 * is never recorded or played into. A recording is always allowed (during a live service too), so a put-back that
 * fails is logged and the recording goes on; the console's next connect or the next measurement tries again.
 */
export async function putBackLeftoverRouting(): Promise<void> {
  await restorePendingRouting().catch((error: unknown) =>
    mixingLogger.warn(
      'The test routing a measurement left was not put back before recording',
      { error: String(error) },
    ),
  )
}
