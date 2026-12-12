import { signWebhookBody } from './signWebhookBody'
import type { Webhook, WebhookPayload } from './types'

const TIMEOUT_MS = 5000

export interface WebhookAttempt {
  /** The receiver's HTTP status; null when it didn't answer. */
  statusCode: number | null
  error: string | null
  durationMs: number
}

function describeError(error: unknown): string {
  if (error instanceof Error && error.name === 'TimeoutError') {
    return `No answer within ${TIMEOUT_MS / 1000} s`
  }
  return error instanceof Error ? error.message : String(error)
}

/**
 * One POST of `payload` to the webhook, signed with its secret when it has
 * one. Never throws: a network error or a timeout comes back in `error`.
 * Redirects are not followed (a 3xx is the answer).
 */
export async function postWebhook(
  webhook: Webhook,
  payload: WebhookPayload,
): Promise<WebhookAttempt> {
  const body = JSON.stringify(payload)
  const started = performance.now()
  const durationMs = () => Math.round(performance.now() - started)
  try {
    const response = await fetch(webhook.url, {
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
      error: null,
      durationMs: durationMs(),
    }
  } catch (error) {
    return {
      statusCode: null,
      error: describeError(error),
      durationMs: durationMs(),
    }
  }
}
