import type {
  CaptureResult,
  PostHogConfig,
} from 'posthog-js/dist/module.slim.js'

import { isWebApp } from '~/config'
import { POSTHOG_HOST } from './postHogProject'
import { sanitizeEvent } from '../utils/sanitizeEvent'

/** Errors that say nothing: ResizeObserver noise, Tauri's "Failed to fetch" while its server restarts. */
function isNoise(event: CaptureResult | null): boolean {
  const props = event?.properties ?? {}
  const messages: string[] = []
  if (typeof props.$exception_message === 'string') {
    messages.push(props.$exception_message)
  }
  const list = props.$exception_list
  if (Array.isArray(list)) {
    for (const item of list) {
      const value = (item as Record<string, unknown> | null)?.value
      if (typeof value === 'string') messages.push(value)
    }
  }
  return messages.some(
    (m) =>
      m.includes('ResizeObserver loop') ||
      (m.includes('Failed to fetch') && '__TAURI_INTERNALS__' in window),
  )
}

/**
 * PostHog, anonymously (see docs/privacy-policy.md): the device's random id,
 * no person profile, no IP or place kept, only the events and properties in
 * analyticsEvents.ts, every text scrubbed (sanitizeEvent). The replay masks
 * every text and input, leaves out images and videos, the network and the
 * console, and reaches before_send uncompressed, so its element attributes
 * and page address are stripped there too.
 */
export function postHogOptions(
  distinctId: string,
  extensions: PostHogConfig['__extensionClasses'],
): Partial<PostHogConfig> {
  return {
    api_host: POSTHOG_HOST,
    __extensionClasses: extensions,
    bootstrap: { distinctID: distinctId },
    person_profiles: 'never',
    internal_or_test_user_hostname: null,
    persistence: 'localStorage',
    // Opted out until posthog.ts opts in on a yes, and again after a reset;
    // an opt-out (a no, or the switch turned off) deletes what it stored.
    opt_out_capturing_by_default: true,
    opt_out_persistence_by_default: true,
    // We use no flags: never a /flags request, on init or after a reset.
    advanced_disable_feature_flags: true,
    // Pages are sent by the router with their route pattern, not their address.
    capture_pageview: false,
    capture_pageleave: true,
    // Presses are sent by our own listener, without any text (installInteractionTracking).
    autocapture: false,
    rageclick: false,
    capture_dead_clicks: false,
    capture_heatmaps: false,
    // No network timing, so the replay records no requests either.
    capture_performance: false,
    save_referrer: false,
    save_campaign_params: false,
    mask_all_text: true,
    mask_all_element_attributes: true,
    disable_session_recording: false,
    // No console messages or network requests in the replay: off here (and
    // capture_performance above), and their events dropped again in
    // before_send (maskSnapshot.ts), whatever PostHog's project settings ask.
    enable_recording_console_log: false,
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: '*',
      maskInputOptions: { password: true, email: true },
      blockSelector: 'img, video, picture, [data-ph-block]',
      recordCrossOriginIframes: false,
      recordHeaders: false,
      recordBody: false,
      // Canvas images can't be scrubbed: never recorded, whatever the project says.
      captureCanvas: { recordCanvas: false },
      slimDOMOptions: 'all',
      compress_events: false,
    },
    capture_exceptions: true,
    // The web app's CSP allows its own scripts only: its build bundles
    // PostHog's extensions (publicAppBuild.ts) instead of fetching them.
    disable_external_dependency_loading: isWebApp,
    // Every request through fetch, which a no aborts (postHogSending.ts); a beacon cannot be.
    __preview_disable_beacon: true,
    before_send: (event) => (isNoise(event) ? null : sanitizeEvent(event)),
  }
}
