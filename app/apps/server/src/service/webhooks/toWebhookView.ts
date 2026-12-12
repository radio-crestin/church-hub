import { listWebhookDeliveries } from './listWebhookDeliveries'
import { maskWebhookUrl } from './maskWebhookUrl'
import type { Webhook, WebhookView } from './types'

const isoTime = (seconds: number) => new Date(seconds * 1000).toISOString()

/**
 * The webhook for the API: its URL masked, no secret (whether it has them),
 * its last delivery.
 */
export function toWebhookView(webhook: Webhook): WebhookView {
  const { url, secret, createdAt, updatedAt, ...rest } = webhook
  return {
    ...rest,
    maskedUrl: maskWebhookUrl(url),
    hasUrl: url.length > 0,
    hasSecret: secret.length > 0,
    createdAt: isoTime(createdAt),
    updatedAt: isoTime(updatedAt),
    lastDelivery: listWebhookDeliveries(webhook.id, 1)[0] ?? null,
  }
}
