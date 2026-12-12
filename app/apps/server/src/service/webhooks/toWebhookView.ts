import { listWebhookDeliveries } from './listWebhookDeliveries'
import type { Webhook, WebhookView } from './types'

const isoTime = (seconds: number) => new Date(seconds * 1000).toISOString()

/** The webhook for the API: no secret, whether it has one, its last delivery. */
export function toWebhookView(webhook: Webhook): WebhookView {
  const { secret, createdAt, updatedAt, ...rest } = webhook
  return {
    ...rest,
    hasSecret: secret.length > 0,
    createdAt: isoTime(createdAt),
    updatedAt: isoTime(updatedAt),
    lastDelivery: listWebhookDeliveries(webhook.id, 1)[0] ?? null,
  }
}
