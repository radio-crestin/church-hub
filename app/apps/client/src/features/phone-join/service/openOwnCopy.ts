import { takeMoveToChurchPc } from '~/features/app-runtime/service/startOver'
import type { ChurchBinding } from '~/features/public-app/service/churchBinding'
import { churchStart } from '~/features/public-app/service/churchServer'
import type { PcConnection } from '~/features/public-app/service/connectToPc'
import { fetchDevice } from '~/features/public-app/service/fetchDevice'
import { DeviceRefusedError } from '~/features/public-app/service/fetchReadUrl'
import {
  enterChurchPc,
  openChurchHere,
} from '~/features/public-app/service/openChurchHere'
import { showBootStep } from '~/features/public-app/service/showBootStep'
import { updateLoadingMessage } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { captureError } from '~/utils/error-handler'
import { createLogger } from '~/utils/logger'
import { settleWithin } from '~/utils/settleWithin'
import { churchInCloud } from './churchInCloud'
import { leaveRemovedChurch } from './leaveRemovedChurch'
import { hasOwnCopy, keepOwnCopy } from './ownCopies'
import { runOnChurchPc } from './runOnChurchPc'
import { showNoChurch } from './showNoChurch'
import { waitForChurchPc } from './waitForChurchPc'

const logger = createLogger('phone-join')

/** With no copy to open here, the church computer gets this long to answer… */
const PC_ANSWERS_MS = 8000
/** …and a phone that just heard it answer waits longer for it. */
const PC_ANSWERED_MS = 30_000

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
 * The church on its computer, the only place this phone can open it from
 * now; false: it doesn't answer in time.
 */
async function openOnChurchPc(
  church: ChurchBinding,
  firstLook: Promise<PcConnection | null>,
): Promise<boolean> {
  updateLoadingMessage(startupText('reachingChurchPc'))
  const within = takeMoveToChurchPc() ? PC_ANSWERED_MS : PC_ANSWERS_MS
  const pc = await settleWithin(firstLook, within, null)
  if (pc) {
    await enterChurchPc(pc, church, runOnChurchPc)
    return true
  }
  void firstLook.then((late) => late?.tunnel.close())
  return false
}

/**
 * Opens the church on this phone: its own server and copy of the church,
 * synced through Church Hub Cloud, and the church computer once it answers
 * (`firstLook`, openChurchHere). Opened before, the copy needs no internet.
 * False: there is none to open yet, nor the computer, and the loading page
 * says why.
 */
export async function openOwnCopy(
  church: ChurchBinding,
  firstLook: Promise<PcConnection | null>,
): Promise<boolean> {
  const start = churchStart(church)
  const inCloud =
    start && !hasOwnCopy(church) ? await churchInCloud(church) : 'found'
  if (!start || inCloud !== 'found') {
    if (await openOnChurchPc(church, firstLook)) return true
    return inCloud === 'noInternet'
      ? showNoChurch(inCloud)
      : waitForChurchPc(church)
  }
  try {
    await openChurchHere({
      church,
      start,
      firstLook,
      events: {
        onStep: showBootStep,
        onRevoked: () => void leaveIfRefused(church),
        onWaiting: () => {},
      },
      useComputer: runOnChurchPc,
      onOwnCopy: () => keepOwnCopy(church),
    })
    return true
  } catch (error) {
    captureError(error, { source: 'startup', component: 'phone-own-copy' })
    return showNoChurch('failed', error)
  }
}
