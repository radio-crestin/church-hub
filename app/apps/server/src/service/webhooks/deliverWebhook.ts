import { getWebhook } from './getWebhook'
import { maskWebhookUrl } from './maskWebhookUrl'
import type { WebhookAttempt } from './postToAddress'
import { postWebhook } from './postWebhook'
import type { Webhook, WebhookDelivery, WebhookPayload } from './types'
import { upsertWebhookDelivery } from './upsertWebhookDelivery'
import { saveInBackground } from '../../db/writeTurns'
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

interface DeliveryOptions {
  /** Whether the webhook, as it is now, still takes this payload. */
  wants: (webhook: Webhook) => boolean
  retryDelays?: readonly number[]
}

/**
 * POSTs `payload` to the webhook `webhookId`, retrying after each of
 * `retryDelays` while it fails in a way that may pass, and records the
 * final outcome as one delivery. Before each attempt the webhook is read
 * again: a changed URL or secret is used at once, and one deleted, without
 * a URL or no longer `wants`-ing the payload gets nothing more. Null when
 * nothing was recorded.
 */
export async function deliverWebhook(
  webhookId: string,
  payload: WebhookPayload,
  { wants, retryDelays = RETRY_DELAYS_MS }: DeliveryOptions,
): Promise<WebhookDelivery | null> {
  const current = () => {
    const webhook = getWebhook(webhookId)
    return webhook?.url && wants(webhook) ? webhook : null
  }
  let attempts = 0
  let webhook = current()
  if (!webhook) return null
  let label = ''
  const post = async (to: Webhook) => {
    attempts += 1
    label = `${payload.event} (${payload.id}) to "${to.name}" at ${maskWebhookUrl(to.url)}`
    const result = await postWebhook(to, payload)
    logger.verbose(
      `${label}, attempt ${attempts}: ${result.statusCode ?? result.failure} in ${result.durationMs} ms`,
    )
    return result
  }

  let attempt = await post(webhook)
  for (const delay of retryDelays) {
    if (succeeded(attempt) || !worthRetrying(attempt)) break
    await Bun.sleep(delay)
    webhook = current()
    if (!webhook) break
    attempt = await post(webhook)
  }

  const ok = succeeded(attempt)
  if (!ok) {
    logger.warning(
      `${label} failed after ${attempts} attempt(s): ${attempt.statusCode ?? attempt.failure}`,
    )
  }
  return saveInBackground(() =>
    upsertWebhookDelivery({
      webhookId,
      eventId: payload.id,
      event: payload.event,
      statusCode: attempt.statusCode,
      ok,
      error: attempt.failure,
      attempts,
      durationMs: attempt.durationMs,
    }),
  )
}
