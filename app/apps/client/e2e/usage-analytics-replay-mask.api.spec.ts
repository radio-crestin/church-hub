import { expect, test } from '@playwright/test'

import { maskSnapshot } from '../src/features/analytics/utils/maskSnapshot'

/**
 * The screen recording's own events carry no address: posthog-js's
 * `$recording_started`, when a URL trigger starts it, names the address it
 * matched; the recording gets the page's route instead. (The browser-driven
 * checks of the recording are in usage-analytics-recording.spec.ts.)
 */

const PAGE = 'app://church-hub/settings/privacy'
const EVENT_CUSTOM = 5

test("$recording_started's matched address becomes the page's route", () => {
  const started = {
    type: EVENT_CUSTOM,
    timestamp: 1,
    data: {
      tag: '$recording_started',
      payload: {
        reason: 'url_trigger_matched',
        matchedUrl: 'https://hub.example.ro/grace-church/settings?t=abc',
      },
    },
  }
  expect(maskSnapshot([started], PAGE, {})).toEqual([
    {
      ...started,
      data: {
        tag: '$recording_started',
        payload: { reason: 'url_trigger_matched', matchedUrl: PAGE },
      },
    },
  ])
})
