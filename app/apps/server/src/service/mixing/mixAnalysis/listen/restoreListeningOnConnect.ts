import { activeConsoleId } from '../../hostfx/slots/activeConsoleId'
import { mixingLogger } from '../../logger'
import { onMixingEvent } from '../../mixingEvents'
import { currentConsole } from '../../recordings/currentConsole'
import { listPendingRestores } from '../../routing/listPendingRestores'
import { routingHolders } from '../../routing/routingHolders'
import { restoreTaps } from '../taps/restoreTaps'

/**
 * Each time a console connects (at start-up, after it was lost), puts back what a listen or a capture had set when
 * Church Hub stopped or the console went away, without anyone asking: it was only ever set for some seconds.
 */
export function restoreListeningOnConnect(): void {
  onMixingEvent((event) => {
    if (event.type !== 'status' || event.status.state !== 'connected') return
    const { key } = currentConsole()
    if (routingHolders.has(key)) return
    if (!listPendingRestores(key).some((p) => p.owner === 'listening')) return
    restoreTaps(activeConsoleId(), {
      source: 'undo',
      reason: null,
      userId: null,
    }).then(
      ({ complete }) =>
        mixingLogger.info('Put back what an interrupted listen had set', {
          complete,
        }),
      (error: unknown) =>
        mixingLogger.error('Putting back an interrupted listen failed', {
          error: String(error),
        }),
    )
  })
}
