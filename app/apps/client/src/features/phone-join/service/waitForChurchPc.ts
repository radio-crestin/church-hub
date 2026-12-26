import { startAgainOnPc } from '~/features/app-runtime/service/startOver'
import type { ChurchBinding } from '~/features/public-app/service/churchBinding'
import { roomAnnounced } from '~/features/remote-access'
import { showNoChurch } from './showNoChurch'

/** How often the relay is asked whether the church's computer is on now. */
const LOOK_EVERY_MS = 5000

/**
 * A church that isn't in the cloud works only with its computer on: the
 * loading page says so, and the church opens by itself once the relay
 * hears from the computer. False: the app doesn't show yet.
 */
export function waitForChurchPc({
  relayUrl,
  pcSignalId,
}: ChurchBinding): false {
  const look = async () => {
    const isOn =
      pcSignalId !== null &&
      document.visibilityState === 'visible' &&
      (await roomAnnounced(relayUrl, pcSignalId))
    if (isOn) startAgainOnPc()
    else setTimeout(look, LOOK_EVERY_MS)
  }
  setTimeout(look, LOOK_EVERY_MS)
  return showNoChurch('worksOnlyWithPc', undefined, startAgainOnPc)
}
