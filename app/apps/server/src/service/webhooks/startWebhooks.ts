import { deliverWebhook } from './deliverWebhook'
import { enqueueDelivery } from './enqueueDelivery'
import { getWebhook } from './getWebhook'
import { webhooksFor } from './webhooksFor'
import { createLogger } from '../../utils/logger'
import { type LiveEvent, onLiveEvent } from '../live-events'

const logger = createLogger('webhooks')

/** Sends `event` to the webhook, unless it was turned off or changed since. */
async function deliverIfStillWanted(webhookId: string, event: LiveEvent) {
  const webhook = getWebhook(webhookId)
  if (!webhook?.isEnabled || !webhook.events.includes(event.event)) return
  await deliverWebhook(webhook, event)
}

/**
 * Queues each live event for every enabled webhook that receives it.
 * Returns the function that stops it.
 */
export function startWebhooks(): () => void {
  return onLiveEvent((event) => {
    for (const webhook of webhooksFor(event.event)) {
      logger.debug(`Queued ${event.event} (${event.id}) for "${webhook.name}"`)
      enqueueDelivery(webhook.id, () => deliverIfStillWanted(webhook.id, event))
    }
  })
}
