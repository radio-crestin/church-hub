import { alternateFamilies } from './address/alternateFamilies'
import { nextAddress } from './address/nextAddress'
import { resolveCheckedAddresses } from './address/resolveCheckedAddresses'
import { postToAddress, type WebhookAttempt } from './postToAddress'
import { signWebhookBody } from './signWebhookBody'
import type { Webhook, WebhookPayload } from './types'

/** One address's time to answer. */
const ADDRESS_TIMEOUT_MS = 5000
/** One attempt's time in all: the lookup and every address tried. */
const ATTEMPT_BUDGET_MS = 10_000

/**
 * One attempt to POST `payload` to the webhook, signed with its secret when
 * it has one, within 10 s: its host is resolved and checked now
 * (resolveCheckedAddresses), then its addresses dialled as checked,
 * IPv4 first, 5 s each (alternateFamilies, nextAddress). Never throws: no
 * answer comes back as a `failure` category. Redirects are not followed.
 */
export async function postWebhook(
  webhook: Webhook,
  payload: WebhookPayload,
): Promise<WebhookAttempt> {
  const started = performance.now()
  const timeLeft = () =>
    Math.min(
      ADDRESS_TIMEOUT_MS,
      ATTEMPT_BUDGET_MS - (performance.now() - started),
    )
  const url = new URL(webhook.url)
  const resolved = await resolveCheckedAddresses(url, timeLeft())
  if (!Array.isArray(resolved)) {
    const durationMs = Math.round(performance.now() - started)
    return { statusCode: null, failure: resolved, durationMs }
  }
  const addresses = alternateFamilies(resolved)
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
    failure: 'timeout',
    durationMs: 0,
  }
  for (
    let index = 0;
    index >= 0 && index < addresses.length;
    index = nextAddress(addresses, index, attempt.failure)
  ) {
    const left = timeLeft()
    if (left <= 0) break
    const address = addresses[index] as string
    attempt = await postToAddress(url, address, { headers, body }, left)
  }
  return attempt
}
