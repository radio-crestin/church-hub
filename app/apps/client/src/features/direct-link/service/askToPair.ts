import { setLoadingError } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'

/**
 * Asks before this device connects to the computer of a code it was opened
 * with: anyone can send such a link, and whoever signs in there would type
 * into the sender's computer, believing it is their church's.
 */
export function askToPair({
  onYes,
  onNo,
}: {
  onYes: () => void
  onNo: () => void
}): void {
  setLoadingError(
    startupText('pairDevice'),
    startupText('pairDeviceHint'),
    { label: startupText('pairDeviceYes'), onClick: onYes },
    undefined,
    false,
    { label: startupText('pairDeviceNo'), onClick: onNo },
  )
}
