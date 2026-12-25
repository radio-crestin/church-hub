import { showConnectingActions } from '~/features/phone-accounts'
import { setLoadingError } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'

/** Why the phone can't show its church now. */
type NoChurch = 'worksOnlyWithPc' | 'noInternet' | 'failed'

const TEXTS = {
  worksOnlyWithPc: ['worksOnlyWithPc', 'worksOnlyWithPcHint'],
  noInternet: ['noInternet', 'noInternetHint'],
  failed: ['errorPhoneStart', 'retryHint'],
} as const

/**
 * Says on the loading page why the church can't open and what to press;
 * back on the internet, the phone tries again by itself. False: the app
 * doesn't show.
 */
export function showNoChurch(
  reason: NoChurch,
  error?: unknown,
  startAgain = () => window.location.reload(),
): false {
  const [title, hint] = TEXTS[reason]
  setLoadingError(
    startupText(title),
    startupText(hint),
    { label: startupText('retry'), onClick: startAgain },
    error instanceof Error ? error.message : undefined,
    reason === 'failed',
  )
  showConnectingActions({ connecting: false })
  window.addEventListener('online', startAgain, { once: true })
  return false
}
