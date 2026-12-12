import { resolveCheckedAddresses } from './address/resolveCheckedAddresses'
import { postToAddress, type WebhookAttempt } from './postToAddress'
import { signWebhookBody } from './signWebhookBody'
import type { Webhook, WebhookPayload } from './types'

/** A failure the next address of the same name may not have. */
const tryNextAddress = (attempt: WebhookAttempt) =>
  attempt.failure === 'connection_refused' || attempt.failure === 'unreachable'

/**
 * One POST of `payload` to the webhook, signed with its secret when it has
 * one, to the addresses its host resolves to now (checked, then dialled as
 * they are: resolveCheckedAddresses, fetchAtAddress), in order until one
 * connects. Never throws: no answer comes back as a `failure` category.
 * Redirects are not followed (a 3xx is the answer).
 */
export async function postWebhook(
  webhook: Webhook,
  payload: WebhookPayload,
): Promise<WebhookAttempt> {
  const url = new URL(webhook.url)
  const addresses = await resolveCheckedAddresses(url)
  if (!Array.isArray(addresses)) {
    return { statusCode: null, failure: addresses, durationMs: 0 }
  }
  const body = JSON.stringify(payload)
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'ChurchHub-Webhooks/1',
    'X-ChurchHub-Event': payload.event,
    'X-ChurchHub-Delivery': payload.id,
    ...(webhook.secret && {
      'X-ChurchHub-Signature': signWebhookBody(body, webhook.secret),
    }),
  }

  let attempt: WebhookAttempt = {
    statusCode: null,
    failure: 'unreachable',
    durationMs: 0,
  }
  for (const address of addresses) {
    attempt = await postToAddress(url, address, { headers, body })
    if (!tryNextAddress(attempt)) break
  }
  return attempt
}
