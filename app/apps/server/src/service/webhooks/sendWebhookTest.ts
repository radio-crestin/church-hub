import { deliverWebhook } from './deliverWebhook'
import { WEBHOOK_TEST_EVENT, type WebhookDelivery } from './types'
import { buildLiveEvent } from '../live-events'

/**
 * POSTs a `webhook.test` event (the envelope of a live one, from the stream
 * and the screens now) to the webhook, once, on or off: the result comes
 * back at once. Null when it has no URL.
 */
export function sendWebhookTest(
  webhookId: string,
): Promise<WebhookDelivery | null> {
  return deliverWebhook(webhookId, buildLiveEvent(WEBHOOK_TEST_EVENT), {
    wants: () => true,
    retryDelays: [],
  })
}
