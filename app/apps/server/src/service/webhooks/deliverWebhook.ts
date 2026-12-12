import { maskWebhookUrl } from './maskWebhookUrl'
import type { WebhookAttempt } from './postToAddress'
import { postWebhook } from './postWebhook'
import type { Webhook, WebhookDelivery, WebhookPayload } from './types'
import { upsertWebhookDelivery } from './upsertWebhookDelivery'
import { createLogger } from '../../utils/logger'

const logger = createLogger('webhooks')

/** The waits before each retry: 4 attempts in all. */
const RETRY_DELAYS_MS = [1000, 5000, 25_000]

const succeeded = ({ statusCode }: WebhookAttempt) =>
  statusCode !== null && statusCode >= 200 && statusCode < 300

/**
 * No answer, 429 or 5xx may pass on a later try; a blocked address never
 * will.
 */
const worthRetrying = ({ statusCode, failure }: WebhookAttempt) =>
  statusCode === null
    ? failure !== 'blocked_address'
    : statusCode === 429 || statusCode >= 500

/**
 * POSTs `payload` to the webhook, retrying after each of `retryDelays` while
 * it fails in a way that may pass, and records the final outcome as one
 * delivery (null once the webhook is deleted).
 */
export async function deliverWebhook(
  webhook: Webhook,
  payload: WebhookPayload,
  retryDelays: readonly number[] = RETRY_DELAYS_MS,
): Promise<WebhookDelivery | null> {
  const label = `${payload.event} (${payload.id}) to "${webhook.name}" at ${maskWebhookUrl(webhook.url)}`
  let attempts = 0
  const post = async () => {
    attempts += 1
    const result = await postWebhook(webhook, payload)
    logger.verbose(
      `${label}, attempt ${attempts}: ${result.statusCode ?? result.failure} in ${result.durationMs} ms`,
    )
    return result
  }

  let attempt = await post()
  for (const delay of retryDelays) {
    if (succeeded(attempt) || !worthRetrying(attempt)) break
    await Bun.sleep(delay)
    attempt = await post()
  }

  const ok = succeeded(attempt)
  if (!ok) {
    logger.warning(
      `${label} failed after ${attempts} attempt(s): ${attempt.statusCode ?? attempt.failure}`,
    )
  }
  return upsertWebhookDelivery({
    webhookId: webhook.id,
    eventId: payload.id,
    event: payload.event,
    statusCode: attempt.statusCode,
    ok,
    error: attempt.failure,
    attempts,
    durationMs: attempt.durationMs,
  })
}
