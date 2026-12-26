import { setAppRuntime } from '~/features/app-runtime/service/appRuntime'
import { takeMoveToChurchPc } from '~/features/app-runtime/service/startOver'
import { watchTypedText } from '~/features/app-runtime/service/unsavedText'
import {
  activateChurch,
  type ChurchBinding,
  listChurchBindings,
  saveChurchBinding,
} from '~/features/public-app/service/churchBinding'
import { connectToPc } from '~/features/public-app/service/connectToPc'
import { setPageChurch } from '~/features/public-app/service/pageChurch'
import { refreshBinding } from '~/features/public-app/service/refreshBinding'
import { adoptSelectedProgram } from '~/features/schedules/service/selectedSchedule'
import { updateLoadingMessage } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { whenLoadingScreenGone } from '~/features/startup/whenLoadingScreenGone'
import { captureError } from '~/utils/error-handler'
import { createLogger } from '~/utils/logger'
import { settleWithin } from '~/utils/settleWithin'
import { leaveRemovedChurch } from './leaveRemovedChurch'
import { openOwnCopy } from './openOwnCopy'
import { runOnChurchPc } from './runOnChurchPc'
import { sendLeftBehind } from './sendLeftBehind'

const logger = createLogger('phone-join')

/**
 * A church computer that is on answers within this, over WebRTC; one that
 * is off is known at once (its room isn't open). Slower, the phone starts
 * on its own copy, and moves once the computer answers (followChurchPc).
 */
const PC_ANSWERS_MS = 8000
/** …and a phone that just heard it answer waits longer for it. */
const PC_ANSWERED_MS = 30_000
/** How long the start waits to hear whether the invite still stands. */
const INVITE_ANSWERS_MS = 2500

/** The church as this phone's one, with this account's own device. */
function openChurch(church: ChurchBinding): void {
  if (!listChurchBindings().some(({ token }) => token === church.token)) {
    saveChurchBinding(church)
  }
  activateChurch(church.churchId)
  setPageChurch(church.churchId)
}

/** The program selected before the app moved here stays selected. */
const adoptProgram = () =>
  adoptSelectedProgram().catch((error) =>
    logger.warn('The selected program was not found here', error),
  )

/**
 * Starts the phone app on the church it joined by an invite: on the church
 * computer when it is on, else on the church's own server in this phone,
 * synced through Church Hub Cloud. True once the app may show; false: it
 * can't, and the loading page says why, or the start screen that the
 * church took the invite back.
 */
export async function startPhoneChurch(
  church: ChurchBinding,
): Promise<boolean> {
  openChurch(church)
  watchTypedText()
  updateLoadingMessage(startupText('reachingChurchPc'))
  const standing = refreshBinding(church)
  const [tunnel, now] = await Promise.all([
    connectToPc(church, takeMoveToChurchPc() ? PC_ANSWERED_MS : PC_ANSWERS_MS),
    settleWithin(standing, INVITE_ANSWERS_MS, church),
  ])
  if (!now) {
    tunnel?.close()
    leaveRemovedChurch()
    return false
  }
  // The cloud answered later than the start could wait.
  void standing.then((late) => late ?? leaveRemovedChurch())
  if (tunnel) {
    setAppRuntime('churchPc')
    runOnChurchPc(tunnel, now)
    await adoptProgram()
    void whenLoadingScreenGone().then(() =>
      sendLeftBehind(now).catch((error) =>
        captureError(error, { source: 'sync', component: 'phone-own-copy' }),
      ),
    )
    return true
  }
  if (!(await openOwnCopy(now))) return false
  await adoptProgram()
  return true
}
