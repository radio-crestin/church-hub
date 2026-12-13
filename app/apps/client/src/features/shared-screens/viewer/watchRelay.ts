import { relayFetch } from '~/features/remote-access/tunnel/relayFetch'
import { createLogger } from '~/utils/logger'
import { backoff, wakeableSleep } from './backoff'
import type { WatchTarget } from './parseWatchUrl'
import { readEventStream } from './readEventStream'
import type { EndReason, Transport, TransportEvents } from './transport'

const logger = createLogger('shared-screens:relay')

/**
 * Watches through the relay: one long-lived stream of snapshots (server-
 * sent events), opened again with backoff whenever it drops. Each snapshot
 * is whole, so a viewer back from a drop needs only the newest, which the
 * relay sends first.
 */
export function watchRelay(
  { relay, channel }: WatchTarget,
  events: TransportEvents,
): Transport {
  const url = `${relay}/shared-screens/${channel}/events`
  const { sleep, wake } = wakeableSleep()
  let stopped = false
  let controller: AbortController | null = null

  const end = (reason: EndReason) => {
    stopped = true
    events.onEnd(reason)
  }

  const run = async () => {
    for (let attempt = 0; !stopped; ) {
      controller = new AbortController()
      try {
        const response = await relayFetch(url, {
          signal: controller.signal,
          cache: 'no-store',
        })
        if (response.status === 410) {
          const { reason } = (await response.json()) as { reason?: EndReason }
          return end(reason === 'expired' ? 'expired' : 'revoked')
        }
        if (!response.ok || !response.body) {
          throw new Error(`The relay answered ${response.status}`)
        }
        attempt = 0
        events.onUp()
        await readEventStream(response.body, (event, data) => {
          if (event === 'snapshot') events.onSnapshot(JSON.parse(data))
          if (event === 'end') end(JSON.parse(data).reason)
        })
      } catch (error) {
        if (!stopped) logger.debug('Relay stream dropped', error)
      }
      if (stopped) return
      events.onDown()
      await sleep(backoff(attempt++, 500, 10_000))
    }
  }
  void run()

  return {
    wake,
    stop: () => {
      stopped = true
      controller?.abort()
      wake()
    },
  }
}
