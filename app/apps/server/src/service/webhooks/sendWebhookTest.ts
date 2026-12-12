import { deliverWebhook } from './deliverWebhook'
import { WEBHOOK_TEST_EVENT, type Webhook, type WebhookDelivery } from './types'
import { buildLiveEvent } from '../live-events'

/**
 * POSTs a `webhook.test` event (the envelope of a live one, from the stream
 * and the screens now) to the webhook, once: the result comes back at once.
 */
export function sendWebhookTest(
  webhook: Webhook,
): Promise<WebhookDelivery | null> {
  return deliverWebhook(webhook, buildLiveEvent(WEBHOOK_TEST_EVENT), [])
}
