import { isBlockedAddress } from './address/isBlockedAddress'
import { InvalidWebhookError } from './InvalidWebhookError'
import type { WebhookInput } from './types'
import { LIVE_EVENT_NAMES, type LiveEventName } from '../live-events'

type ValidWebhookFields = Required<Omit<WebhookInput, 'secret'>>

function validUrl(value: unknown): string {
  const text = String(value ?? '').trim()
  if (!text) throw new InvalidWebhookError('The URL is required')
  const url = URL.parse(text)
  if (url?.protocol !== 'http:' && url?.protocol !== 'https:') {
    throw new InvalidWebhookError('The URL must be an http(s) address')
  }
  if (isBlockedAddress(url.hostname)) {
    throw new InvalidWebhookError(
      'The URL points at a link-local address (169.254.0.0/16, fe80::/10), where cloud metadata is served',
    )
  }
  return url.toString()
}

function validEvents(value: unknown): LiveEventName[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new InvalidWebhookError('Pick at least one event')
  }
  const unknown = value.filter(
    (name) => !LIVE_EVENT_NAMES.includes(name as LiveEventName),
  )
  if (unknown.length > 0) {
    throw new InvalidWebhookError(`Unknown events: ${unknown.join(', ')}`)
  }
  return [...new Set(value as LiveEventName[])]
}

/**
 * A save's fields, trimmed and checked: a name, an http(s) URL (LAN and
 * loopback addresses too: churches post to their own systems; never
 * link-local) and known event names. Throws InvalidWebhookError naming the
 * first bad one, never quoting the URL (it can hold a token).
 */
export function validateWebhookInput(
  input: Partial<WebhookInput>,
): ValidWebhookFields {
  const name = String(input.name ?? '').trim()
  if (!name) throw new InvalidWebhookError('The name is required')
  return {
    name,
    url: validUrl(input.url),
    events: validEvents(input.events),
    isEnabled: input.isEnabled ?? true,
  }
}
