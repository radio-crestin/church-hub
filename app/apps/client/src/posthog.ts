import type { PostHog } from 'posthog-js/dist/module.slim.js'

import {
  type AnalyticsConsent,
  fetchConsent,
} from './features/analytics/services/analyticsConsent'
import {
  answerIn,
  answersAsComputer,
  getLocalAnswer,
} from './features/analytics/services/deviceAnswer'
import {
  dropOtherPostHogId,
  forgetDeviceId,
  getDeviceId,
} from './features/analytics/services/deviceId'
import { installInteractionTracking } from './features/analytics/services/installInteractionTracking'
import {
  loadPostHog,
  loadPostHogExtensions,
  postHogConsented,
  postHogStarted,
  setPostHogConsent,
  whenPostHogLoaded,
} from './features/analytics/services/postHogClient'
import { postHogOptions } from './features/analytics/services/postHogOptions'
import { POSTHOG_TOKEN } from './features/analytics/services/postHogProject'
import {
  sendingOptions,
  stopSending,
} from './features/analytics/services/postHogSending'
import { trackEvent } from './features/analytics/services/trackEvent'
import { USAGE_DATA_ANSWER_KEY } from './features/analytics/services/usageDataAnswerKey'
import {
  getCurrentFeature,
  isRouteKnown,
} from './features/analytics/utils/currentRoute'
import { isDemoPage } from './features/demo'
import { appRouteOf } from './utils/appBasepath'
import { createLogger } from './utils/logger'

const logger = createLogger('analytics')

/** How long to keep asking a server that is still starting (2 s apart). */
const CONSENT_ATTEMPTS = 90

/**
 * Pages where PostHog never starts: no token, no replay, no events. The
 * projection screens (/screen/*, on projectors and OBS scenes), the
 * three-second monitor badges, a chat guest's page (`/chat/guest`), and the
 * landing page's demo (`/demo`, its screen too). A reload onto another page starts afresh.
 */
export function isPostHogDisabledRoute(): boolean {
  // Under a church's address too (`/<slug>/screen/2`).
  const route = appRouteOf(window.location.pathname)
  return (
    route.startsWith('/screen/') ||
    route.startsWith('/monitor-badge/') ||
    // A chat guest's page: its address holds the secret link's token.
    route.startsWith('/chat/guest') ||
    isDemoPage()
  )
}

/**
 * The id this device reports under, while its user accepted and the
 * installation's switch is on; else null, and nothing is sent. The church
 * computer's windows report under the computer's id, from its server.
 */
function consentedDistinctId(consent: AnalyticsConsent): string | null {
  if (!consent.enabled || answerIn(consent) !== 'accepted') return null
  return answersAsComputer()
    ? (consent.computer?.deviceId ?? null)
    : getDeviceId()
}

/** Sent with every event, under whatever id the device reports as. */
function registerCommon(posthog: PostHog, installId: string): void {
  posthog.register({
    install_id: installId,
    component: 'client',
    runtime: '__TAURI_INTERNALS__' in window ? 'tauri' : 'browser',
    release: `church-hub@${window.__appVersion || '0.0.0'}`,
    environment: window.__envMode || 'development',
  })
}

/**
 * Yes again after a no in the same page: PostHog was reset then, so it goes
 * on under the device's id (a new one after a no), as bootstrap sets it.
 */
function resumePostHog(
  posthog: PostHog,
  installId: string,
  distinctId: string,
) {
  posthog.set_config({ fetch_options: sendingOptions() })
  posthog.register({ distinct_id: distinctId, $device_id: distinctId })
  registerCommon(posthog, installId)
  posthog.opt_in_capturing()
  posthog.startSessionRecording()
}

/** Starts PostHog (postHogOptions.ts). Its code loads first: turned off meanwhile, it never starts. */
async function startPostHog(
  installId: string,
  distinctId: string,
): Promise<void> {
  setPostHogConsent(true)
  const [posthog, extensions] = await Promise.all([
    loadPostHog(),
    loadPostHogExtensions(),
  ])
  if (!postHogConsented()) return
  if (posthog.__loaded) {
    resumePostHog(posthog, installId, distinctId)
    return
  }

  dropOtherPostHogId(distinctId)
  posthog.init(POSTHOG_TOKEN, {
    ...postHogOptions(distinctId, extensions),
    fetch_options: sendingOptions(),
  })
  // Opted out until now (opt_out_capturing_by_default).
  posthog.opt_in_capturing()
  registerCommon(posthog, installId)

  postHogStarted(posthog)
  // Boot heartbeat — filter `app_started` + `component:"client"` in the
  // PostHog dashboard to confirm the client's capture path is healthy.
  posthog.capture('app_started')
  // Started after the first page resolved (waiting for the server's
  // answer, or for PostHog's code): that page's view was not sent yet.
  if (isRouteKnown()) trackEvent('$pageview', { feature: getCurrentFeature() })
  installInteractionTracking()
}

/**
 * Stops at once: no more events, errors or replay, and nothing queued
 * before goes out. PostHog forgets its ids and session, and its opt-out
 * deletes what it stored (opt_out_persistence_by_default).
 */
function stopPostHog(): void {
  setPostHogConsent(false)
  stopSending()
  whenPostHogLoaded((posthog) => {
    if (!posthog.__loaded) return
    // First: the recorder's stop() flushes its buffer through capture(),
    // which then drops it. The reset clears the opt-out, and
    // opt_out_capturing_by_default keeps it opted out.
    posthog.opt_out_capturing()
    posthog.stopSessionRecording()
    posthog.reset()
  })
}

/** The id this window last started or stopped under (null: stopped); undefined before the first. */
let applied: string | null | undefined

/**
 * Applies this device's answer and the installation's switch: both yes
 * starts PostHog; either no stops it at once, and a device that is not yes
 * forgets its id. Only acts on a change, so every path may call it.
 */
export function applyConsent(consent: AnalyticsConsent): void {
  if (isPostHogDisabledRoute()) return
  if (answerIn(consent) !== 'accepted') forgetDeviceId()
  const distinctId = consentedDistinctId(consent)
  if (distinctId === applied) return
  applied = distinctId
  if (distinctId) void startPostHog(consent.installId, distinctId)
  else stopPostHog()
}

/**
 * A no given in this window (its answer, the computer's, the installation's
 * switch): stops at once, before and whatever the server answers.
 */
export function stopAtOnce(): void {
  if (!applied) return
  applied = null
  stopPostHog()
}

/**
 * Asks the server again and applies its answer: a change announced over the
 * WebSocket, or made in another window of this device. Unreachable, nothing
 * changes.
 */
export async function refreshConsent(): Promise<void> {
  if (isPostHogDisabledRoute()) return
  try {
    applyConsent(await fetchConsent())
  } catch (error) {
    logger.debug(`Usage-data answer not refreshed: ${error}`)
  }
}

/**
 * This device's answer changed in another window of the browser: a no
 * stops here at once, server or not; then the server's answer applies.
 */
function onAnswerElsewhere(event: StorageEvent): void {
  if (event.key !== USAGE_DATA_ANSWER_KEY) return
  if (event.newValue !== 'accepted') stopAtOnce()
  void refreshConsent()
}

/** Asks the server (it may still be starting) and applies its answer. */
async function syncConsent(attempt = 1): Promise<void> {
  try {
    applyConsent(await fetchConsent())
  } catch {
    if (attempt < CONSENT_ATTEMPTS) {
      window.setTimeout(() => void syncConsent(attempt + 1), 2000)
    }
  }
}

/**
 * Starts nothing until the server confirms, in this session, that the
 * installation's switch is on and this device said yes; with no answer
 * (offline, the retries given up) nothing starts, until one comes (a
 * WebSocket announcement or another window's change). A device that has not
 * said yes keeps no id.
 */
export function initPostHog(): void {
  if (isPostHogDisabledRoute()) return
  if (!answersAsComputer() && getLocalAnswer() !== 'accepted') forgetDeviceId()
  window.addEventListener('storage', onAnswerElsewhere)
  keepConsentFresh()
  void syncConsent()
}

/** How often a visible window asks again, for pages with no WebSocket (a shared song or screen). */
const RECHECK_MS = 60_000

/** Asks the server again whenever the window shows, and every minute while it does. */
function keepConsentFresh(): void {
  const visible = () => document.visibilityState === 'visible'
  document.addEventListener('visibilitychange', () => {
    if (visible()) void refreshConsent()
  })
  window.setInterval(() => {
    if (visible()) void refreshConsent()
  }, RECHECK_MS)
}
