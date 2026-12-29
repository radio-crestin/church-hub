import { inConsoleTurn } from '../../../changes/consoleTurn'
import { capturesNow } from '../../../listen/capturesNow'
import { currentListen } from '../../../listen/currentListen'
import { endListen } from '../../../listen/endListen'
import { mixingLogger } from '../../../logger'
import { onMixingEvent } from '../../../mixingEvents'

/**
 * Each time a console connects, ends the solo a capture had on when Church Hub stopped or the console went away, so
 * the operator's own solos are back without anyone asking. A person's listen stays on: they end it.
 */
export function endInterruptedSolo(): void {
  onMixingEvent((event) => {
    if (event.type !== 'status' || event.status.state !== 'connected') return
    inConsoleTurn(async () => {
      const left = currentListen()
      if (!left?.by.forCapture || capturesNow.has(left.id)) return
      const { restoreFailed } = await endListen(left)
      mixingLogger.info(
        'Put back the solos an interrupted capture had changed',
        {
          restoreFailed,
        },
      )
    }).catch((error: unknown) =>
      mixingLogger.error('Putting back an interrupted solo failed', {
        error: String(error),
      }),
    )
  })
}
