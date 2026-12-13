import { randomUUID } from '~/utils/randomUUID'
import { POSTHOG_TOKEN } from './postHogProject'

const KEY = 'church-hub:analytics-device-id'
/** PostHog's own state, the id it was given included. */
const POSTHOG_STATE = `ph_${POSTHOG_TOKEN}_posthog`

/**
 * A random id for this browser or phone, made once its user accepted sharing
 * usage data and kept in localStorage: the PostHog distinct id.
 */
export function getDeviceId(): string {
  const saved = localStorage.getItem(KEY)
  if (saved) return saved
  const id = randomUUID()
  localStorage.setItem(KEY, id)
  return id
}

/**
 * This device is not (or no longer) a yes: its id goes at once, with
 * PostHog's copy of it (and any left by versions that started PostHog
 * unasked); a later yes makes a new one.
 */
export function forgetDeviceId(): void {
  localStorage.removeItem(KEY)
  localStorage.removeItem(POSTHOG_STATE)
}

/**
 * PostHog keeps the id it was first given over the one it is started with:
 * a state left under another id (an earlier version's, or this window's
 * before the computer accepted) goes, so the device's own id is used.
 */
export function dropOtherPostHogId(distinctId: string): void {
  const raw = localStorage.getItem(POSTHOG_STATE)
  if (!raw) return
  const saved = (JSON.parse(raw) as { distinct_id?: unknown }).distinct_id
  if (saved !== distinctId) localStorage.removeItem(POSTHOG_STATE)
}
