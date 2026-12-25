import { WEB_APP_API_ORIGIN } from '~/config'
import { setAppRuntime } from '~/features/app-runtime/service/appRuntime'
import { followChurchPc } from '~/features/app-runtime/service/followChurchPc'
import { type BrowserServer, openSharedServer } from '~/features/browser-server'
import type { ChurchBinding } from '~/features/public-app/service/churchBinding'
import {
  churchServerRole,
  churchStart,
} from '~/features/public-app/service/churchServer'
import { fetchDevice } from '~/features/public-app/service/fetchDevice'
import { DeviceRefusedError } from '~/features/public-app/service/fetchReadUrl'
import { showBootStep } from '~/features/public-app/service/showBootStep'
import { installTunnel } from '~/features/remote-access'
import { hostScreensInBrowser } from '~/features/screen-links/service/screenHost'
import { setStoredUserToken } from '~/service/api-url'
import { captureError } from '~/utils/error-handler'
import { createLogger } from '~/utils/logger'
import { churchInCloud } from './churchInCloud'
import { leaveRemovedChurch } from './leaveRemovedChurch'
import { hasOwnCopy, keepOwnCopy } from './ownCopies'
import { showNoChurch } from './showNoChurch'
import { waitForChurchPc } from './waitForChurchPc'

const logger = createLogger('phone-join')

/** The sync service refused the device's token: the invite was taken back? */
async function leaveIfRefused(church: ChurchBinding): Promise<void> {
  try {
    await fetchDevice(church)
    logger.warn('The sync service refused this phone, but it is still joined')
  } catch (error) {
    if (error instanceof DeviceRefusedError) leaveRemovedChurch()
    else logger.warn('Could not check whether the invite still stands', error)
  }
}

/**
 * Runs the church on this phone, the church computer off: its own server
 * and copy of the church, synced through Church Hub Cloud, until the
 * computer is on again (followChurchPc). Opened before, the copy needs no
 * internet. False: there is none to open yet, and the loading page says why.
 */
export async function openOwnCopy(church: ChurchBinding): Promise<boolean> {
  const start = churchStart(church)
  if (!start) return waitForChurchPc(church)
  if (!hasOwnCopy(church)) {
    const answer = await churchInCloud(church)
    if (answer === 'worksOnlyWithPc') return waitForChurchPc(church)
    if (answer !== 'found') return showNoChurch(answer)
  }
  setAppRuntime('browser')
  const { onLead, onStepDown } = churchServerRole(church)
  let running: BrowserServer | null = null
  const sendUnsent = async () => {
    const sent = (await running?.sendUnsent()) ?? false
    if (sent) keepOwnCopy(church, false)
    return sent
  }
  const pc = followChurchPc(church, sendUnsent)
  try {
    const server = await openSharedServer(start, {
      onStep: showBootStep,
      onRevoked: () => void leaveIfRefused(church),
      onPcLive: pc.lookNow,
      onWaiting: () => {},
      onLead: (leading) => {
        running = leading
        onLead(leading)
      },
      onStepDown,
    })
    setStoredUserToken(server.userToken)
    installTunnel(server.tunnel, WEB_APP_API_ORIGIN)
    server.tunnel.onClose(() => window.location.reload())
    hostScreensInBrowser()
    keepOwnCopy(church, true)
    return true
  } catch (error) {
    captureError(error, { source: 'startup', component: 'phone-own-copy' })
    return showNoChurch('failed', error)
  }
}
