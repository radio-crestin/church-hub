import { LIVE_EVENT_NAMES, type LiveEventName } from '../live-events'

type WebhookEventGroupId = 'livestream' | 'presentation' | 'obs'

export interface WebhookEventGroup {
  id: WebhookEventGroupId
  events: LiveEventName[]
}

function groupOf(name: LiveEventName): WebhookEventGroupId {
  if (name.startsWith('stream.')) return 'livestream'
  if (name.startsWith('obs.')) return 'obs'
  return 'presentation'
}

/**
 * The events a webhook can receive, grouped as Settings lists them: the
 * livestream's, what the screens show, and OBS's.
 */
export const WEBHOOK_EVENT_GROUPS: WebhookEventGroup[] = (
  ['livestream', 'presentation', 'obs'] as const
).map((id) => ({
  id,
  events: LIVE_EVENT_NAMES.filter((name) => groupOf(name) === id),
}))
