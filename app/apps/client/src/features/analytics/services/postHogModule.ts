import {
  ErrorTrackingExtensions,
  SessionReplayExtensions,
} from 'posthog-js/dist/extension-bundles.js'
import posthog from 'posthog-js/dist/module.slim.js'

/**
 * PostHog's slim build with only what we use: the screen recorder and error
 * capture. No console logs, conversations, surveys, toolbar, feature flags
 * or anything else that would send outside before_send and the user's answer.
 * The web app's build swaps in the scripts these load (publicAppBuild.ts).
 */
export const POSTHOG_EXTENSIONS = {
  ...SessionReplayExtensions,
  ...ErrorTrackingExtensions,
}

export default posthog
