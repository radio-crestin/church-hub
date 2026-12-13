import { setLoadingError } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { leavePhoneDemo } from './leavePhoneDemo'

/** Why the demo can't start: offline, no public library yet, or a failure. */
export type PhoneDemoState = 'offline' | 'unavailable' | 'failed'

const TEXTS = {
  offline: ['demoNeedsInternet', 'demoNeedsInternetHint'],
  unavailable: ['demoUnavailable', 'demoUnavailableHint'],
  failed: ['demoFailed', 'demoFailedHint'],
} as const

/**
 * The demo's loading page, when it can't start: what happened, "Try
 * again", and the way back to the first screen (iOS has no Back). Only a
 * failure is said to be reported (startPhoneDemo reports it).
 */
export function showPhoneDemoState(
  state: PhoneDemoState,
  detail?: string,
): void {
  const [message, hint] = TEXTS[state]
  setLoadingError(
    startupText(message),
    startupText(hint),
    { label: startupText('retry'), onClick: () => window.location.reload() },
    detail,
    state === 'failed',
    { label: startupText('backToStart'), onClick: leavePhoneDemo },
  )
}
