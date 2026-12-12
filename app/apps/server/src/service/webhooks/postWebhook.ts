import { lookupBlockedHost } from './address/lookupBlockedHost'
import { type DeliveryFailure, toDeliveryFailure } from './deliveryFailure'
import { signWebhookBody } from './signWebhookBody'
import type { Webhook, WebhookPayload } from './types'
import { createLogger } from '../../utils/logger'

const logger = createLogger('webhooks')

const TIMEOUT_MS = 5000

export interface WebhookAttempt {
  /** The receiver's HTTP status; null when it didn't answer. */
  statusCode: number | null
  /** Why it didn't answer. */
  failure: DeliveryFailure | null
  durationMs: number
}

/**
 * One POST of `payload` to the webhook, signed with its secret when it has
 * one, after checking where its host resolves to now. Never throws: no
 * answer comes back as a `failure` category. Redirects are not followed
 * (a 3xx is the answer).
 */
export async function postWebhook(
  webhook: Webhook,
  payload: WebhookPayload,
): Promise<WebhookAttempt> {
  const body = JSON.stringify(payload)
  const started = performance.now()
  const durationMs = () => Math.round(performance.now() - started)
  const url = new URL(webhook.url)

  const blocked = await lookupBlockedHost(url)
  if (blocked) return { statusCode: null, failure: blocked, durationMs: 0 }
  try {
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'ChurchHub-Webhooks/1',
        'X-ChurchHub-Event': payload.event,
        'X-ChurchHub-Delivery': payload.id,
        ...(webhook.secret && {
          'X-ChurchHub-Signature': signWebhookBody(body, webhook.secret),
        }),
      },
      body,
    })
    await response.body?.cancel()
    return {
      statusCode: response.status,
      failure: null,
      durationMs: durationMs(),
    }
  } catch (error) {
    const failure = toDeliveryFailure(error)
    // The code only: an error's message can hold the URL and its token.
    const { name, code } = error as { name?: string; code?: unknown }
    logger.debug(`POST to ${url.host} failed: ${failure} (${name} ${code})`)
    return { statusCode: null, failure, durationMs: durationMs() }
  }
}
