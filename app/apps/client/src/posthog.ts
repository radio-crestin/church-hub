import type { PostHog } from 'posthog-js'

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
  postHogConsented,
  postHogStarted,
  setPostHogConsent,
  whenPostHogLoaded,
} from './features/analytics/services/postHogClient'
import { postHogOptions } from './features/analytics/services/postHogOptions'
import { POSTHOG_TOKEN } from './features/analytics/services/postHogProject'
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
 * Routes that must NEVER show PostHog UI. /screen/* is rendered on
 * projectors and OBS scenes — surfacing the support widget there would
 * leak our internal chrome onto the church's main screen.
 *
 * We don't merely hide the widget on these routes; we skip `posthog.init`
 * entirely so no token, no replay, no events are set up. A reload
 * onto a non-screen route gets a fresh init. The landing page's demo
 * (`/demo`, its screen too) sends nothing either.
 */
export function isPostHogDisabledRoute(): boolean {
  // Under a church's address too (`/<slug>/screen/2`).
  const route = appRouteOf(window.location.pathname)
  return route.startsWith('/screen/') || isDemoPage()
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
  const posthog = await loadPostHog()
  if (!postHogConsented()) return
  if (posthog.__loaded) {
    resumePostHog(posthog, installId, distinctId)
    return
  }

  dropOtherPostHogId(distinctId)
  posthog.init(POSTHOG_TOKEN, postHogOptions(distinctId))
  // Declined on an earlier load, accepted since: PostHog keeps its own
  // opt-out, so lift it.
  if (posthog.has_opted_out_capturing()) posthog.opt_in_capturing()
  registerCommon(posthog, installId)

  postHogStarted(posthog)
  // Boot heartbeat — filter `app_started` + `component:"client"` in the
  // PostHog dashboard to confirm the client's capture path is healthy.
  posthog.capture('app_started')
  // Started after the first page resolved (waiting for the server's
  // answer, or for PostHog's code): that page's view was not sent yet.
  if (isRouteKnown()) trackEvent('$pageview', { feature: getCurrentFeature() })
  installInteractionTracking()

  // PostHog conversations auto-injects a floating chat button on every
  // page. We never want that button visible — feedback is opened from
  // our sidebar via the JS API. Calling `hide()` once isn't enough: the
  // widget re-shows itself after various internal events, so we keep
  // the suppression running for the life of the page.
  keepConversationsWidgetHidden(posthog)
}

/**
 * Stops at once: no more events, errors or replay. PostHog forgets its ids
 * and session, and its opt-out deletes what it stored
 * (opt_out_persistence_by_default).
 */
function stopPostHog(): void {
  setPostHogConsent(false)
  whenPostHogLoaded((posthog) => {
    if (!posthog.__loaded) return
    posthog.stopSessionRecording()
    posthog.reset()
    // After reset, which clears PostHog's own consent state.
    posthog.opt_out_capturing()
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
  if (event.newValue !== 'accepted' && applied) {
    applied = null
    stopPostHog()
  }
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
  void syncConsent()
}

function keepConversationsWidgetHidden(posthog: PostHog): void {
  let loadAttempts = 0
  const armSuppression = () => {
    if (posthog.conversations?.isAvailable?.()) {
      const force = () => {
        try {
          if (posthog.conversations?.isVisible?.()) {
            posthog.conversations.hide()
          }
        } catch {
          // ignore
        }
      }
      force()
      // Periodic re-hide. 1s is responsive enough that the floating
      // button is gone before the user can act on it, and cheap enough
      // to run forever (boolean check + maybe one hide() call).
      window.setInterval(force, 1000)
      return
    }
    loadAttempts += 1
    // Conversations is opt-in per project. Stop polling after ~30s if
    // the module never loads — there's nothing to hide in that case.
    if (loadAttempts > 60) return
    window.setTimeout(armSuppression, 500)
  }
  armSuppression()
}
