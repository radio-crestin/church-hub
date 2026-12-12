import { InvalidWebhookError } from './InvalidWebhookError'
import type { WebhookInput } from './types'
import { LIVE_EVENT_NAMES, type LiveEventName } from '../live-events'

type ValidWebhookFields = Required<Omit<WebhookInput, 'secret'>>

function validUrl(value: unknown): string {
  const url = URL.parse(String(value ?? '').trim())
  if (url?.protocol !== 'http:' && url?.protocol !== 'https:') {
    throw new InvalidWebhookError('The URL must be an http(s) address')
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
 * loopback addresses too: churches post to their own systems) and known
 * event names. Throws InvalidWebhookError naming the first bad one.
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
