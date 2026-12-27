import { deliverWebhook } from './deliverWebhook'
import { enqueueDelivery } from './enqueueDelivery'
import { webhooksFor } from './webhooksFor'
import { createLogger } from '../../utils/logger'
import { isPaused } from '../automations/gate/pausedTypes'
import { onLiveEvent } from '../live-events'

const logger = createLogger('webhooks')

/**
 * Queues each live event for every enabled webhook with a URL that receives
 * it; each attempt checks it still does (deliverWebhook). Returns the
 * function that stops it.
 */
export function startWebhooks(): () => void {
  return onLiveEvent((event) => {
    if (isPaused('background')) return
    for (const webhook of webhooksFor(event.event)) {
      logger.debug(`Queued ${event.event} (${event.id}) for "${webhook.name}"`)
      enqueueDelivery(webhook.id, () =>
        deliverWebhook(webhook.id, event, {
          wants: (now) => now.isEnabled && now.events.includes(event.event),
        }),
      )
    }
  })
}
