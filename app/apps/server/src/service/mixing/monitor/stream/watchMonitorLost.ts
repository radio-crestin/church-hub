import { endMonitorStream } from './endMonitorStream'
import { monitorStreams } from './monitorStreams'
import { mixingLogger } from '../../logger'
import { onMixingEvent } from '../../mixingEvents'
import { monitorStatus } from '../routing/monitorStatus'

/** A burst of console changes (a scene load) is checked once, after it settles; steady ones (an EQ drag) stop putting it off after MOST_WAIT_MS. */
const SETTLE_MS = 1000
const MOST_WAIT_MS = 5000

let watching = false
let timer: ReturnType<typeof setTimeout> | null = null
/** When the check now waiting was first asked for. */
let waitingSince = 0

/** Ends the streams whose routing the console lost: their USB sends carry something else now. */
async function endLostStreams(): Promise<void> {
  if (monitorStreams.size === 0) return
  const status = await monitorStatus()
  for (const routing of status.routings) {
    if (routing.state !== 'lost' || !monitorStreams.has(routing.mixKey))
      continue
    endMonitorStream(routing.mixKey, {
      code: 'lost',
      message: `The console lost ${routing.label}'s routing (a scene load?): route it again.`,
    })
  }
}

/**
 * While a mix streams, checks its routing after the console's parameters,
 * the change log or a scene change: one the console lost ends its stream.
 * Subscribed once, on the first stream; costs nothing while none runs.
 */
export function watchMonitorLost(): void {
  if (watching) return
  watching = true
  onMixingEvent((event) => {
    if (
      monitorStreams.size === 0 ||
      (event.type !== 'params' &&
        event.type !== 'changes' &&
        event.type !== 'scenes')
    )
      return
    const now = Date.now()
    if (!timer) waitingSince = now
    else if (now - waitingSince >= MOST_WAIT_MS) return
    else clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      endLostStreams().catch((error: unknown) =>
        mixingLogger.warn('Monitor routing check failed', {
          error: String(error),
        }),
      )
    }, SETTLE_MS)
  })
}
