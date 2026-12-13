import type { CaptureResult } from 'posthog-js/dist/module.slim.js'

import { churchSlug } from '~/utils/appBasepath'
import { getCurrentRoute } from './currentRoute'
import { maskSnapshot } from './maskSnapshot'
import {
  type KnownSecrets,
  scrubSecretsIn,
} from '../../../../../server/src/service/analytics/scrubSecrets'
import {
  CLIENT_EVENTS,
  COMMON_PROPERTIES,
  POSTHOG_PROPERTIES,
  POSTHOG_PROPERTY_PREFIXES,
} from '../analyticsEvents'

const ALWAYS_ALLOWED = new Set<string>([
  ...COMMON_PROPERTIES,
  ...POSTHOG_PROPERTIES,
])

function isAllowed(event: string, key: string): boolean {
  if (ALWAYS_ALLOWED.has(key)) return true
  const own = CLIENT_EVENTS[event as keyof typeof CLIENT_EVENTS] as
    | readonly string[]
    | undefined
  if (own?.includes(key)) return true
  const prefix =
    POSTHOG_PROPERTY_PREFIXES[event as keyof typeof POSTHOG_PROPERTY_PREFIXES]
  return !!prefix && key.startsWith(prefix)
}

/** PostHog's project token and the random ids it reports under: sent as they are (the scrub would take them for secrets). */
const IDENTIFIERS = new Set([
  'token',
  'distinct_id',
  '$device_id',
  '$session_id',
  '$window_id',
  '$insert_id',
  'install_id',
])

function sanitizeValue(
  key: string,
  value: unknown,
  page: string,
  known: KnownSecrets,
): unknown {
  if (key === '$snapshot_data') return maskSnapshot(value, page, known)
  return IDENTIFIERS.has(key) ? value : scrubSecretsIn(value, known)
}

/** The web app's church, by its address (`/<slug>/…`): never in what is sent. */
function knownSecrets(): KnownSecrets {
  const slug = churchSlug()
  return slug ? { names: [slug] } : {}
}

/**
 * PostHog's `before_send`: lets through only the events and properties in
 * analyticsEvents.ts, takes secrets, addresses and user folders out of every
 * text (scrubSecrets.ts, shared with the server) and the screen recording
 * (maskSnapshot.ts), and puts the route pattern wherever an address or path
 * would be. Returns null for any other event (rage clicks, web vitals,
 * surveys, …).
 */
export function sanitizeEvent(
  event: CaptureResult | null,
): CaptureResult | null {
  if (!event || !(event.event in CLIENT_EVENTS)) return null

  const route = getCurrentRoute()
  const page = `app://church-hub${route}`
  const known = knownSecrets()
  const properties: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(event.properties ?? {})) {
    if (isAllowed(event.event, key)) {
      properties[key] = sanitizeValue(key, value, page, known)
    }
  }
  if (properties.$snapshot_data === null) return null

  return {
    ...event,
    $set: undefined,
    $set_once: undefined,
    properties: {
      ...properties,
      $current_url: page,
      $host: 'church-hub',
      $pathname: route,
      route,
      // Anonymous: no person profile, PostHog keeps no IP and looks up no place.
      $process_person_profile: false,
      $ip: null,
      $geoip_disable: true,
    },
  }
}
