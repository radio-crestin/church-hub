import { setLoadingError } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { setApiUrl } from '~/service/api-url'
import { PAIR_PATH, parsePairingUrl } from './pairingUrl'

/** Whether the phone app was opened on a church computer's code (`/pair#…`). */
export const isPairingLink = (
  pathname: string = window.location.pathname,
): boolean => pathname.replace(/\/+$/, '') === PAIR_PATH

const startOnHome = () => {
  // The code leaves the address before the app reads or logs it.
  window.history.replaceState(null, '', '/')
  window.location.reload()
}

/**
 * The phone app opened by a church computer's code (its camera scanned it,
 * or the link was tapped): asks first, since anyone can send such a link,
 * then connects to that computer from then on, as "Scan the QR code" does.
 */
export function openPairingLink(): void {
  const address = window.location.href
  if (!parsePairingUrl(address)) {
    setLoadingError(
      startupText('codeUnknown'),
      startupText('codeUnknownHint'),
      { label: startupText('backToStart'), onClick: startOnHome },
      undefined,
      false,
    )
    return
  }
  setLoadingError(
    startupText('pairPhone'),
    startupText('pairPhoneHint'),
    {
      label: startupText('pairPhoneYes'),
      onClick: () => {
        setApiUrl(address)
        startOnHome()
      },
    },
    undefined,
    false,
    { label: startupText('pairPhoneNo'), onClick: startOnHome },
  )
}
