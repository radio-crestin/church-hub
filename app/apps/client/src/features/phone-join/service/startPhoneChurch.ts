import { watchTypedText } from '~/features/app-runtime/service/unsavedText'
import {
  activateChurch,
  type ChurchBinding,
  listChurchBindings,
  saveChurchBinding,
} from '~/features/public-app/service/churchBinding'
import {
  type PcConnection,
  reachPc,
} from '~/features/public-app/service/connectToPc'
import { setPageChurch } from '~/features/public-app/service/pageChurch'
import { refreshBinding } from '~/features/public-app/service/refreshBinding'
import { leaveRemovedChurch } from './leaveRemovedChurch'
import { openOwnCopy } from './openOwnCopy'

/** The church as this phone's one, with this account's own device. */
function openChurch(church: ChurchBinding): void {
  if (!listChurchBindings().some(({ token }) => token === church.token)) {
    saveChurchBinding(church)
  }
  activateChurch(church.churchId)
  setPageChurch(church.churchId)
}

/** The church computer, asked where the phone knew it, then where the cloud says it is now. */
async function findPc(
  church: ChurchBinding,
  standing: Promise<ChurchBinding | null>,
): Promise<PcConnection | null> {
  const found = await reachPc(church)
  if (found) return found
  const now = await standing
  if (!now || now.pcSignalId === church.pcSignalId) return null
  return reachPc(now)
}

/**
 * Starts the phone app on the church it joined by an invite: at once, on
 * the church's own server in this phone, synced through Church Hub Cloud,
 * while the church computer is looked for behind it (openChurchHere). True
 * once the app may show; false: it can't, and the loading page says why. A
 * church that took the invite back is left as soon as the cloud says so.
 */
export async function startPhoneChurch(
  church: ChurchBinding,
): Promise<boolean> {
  openChurch(church)
  watchTypedText()
  const standing = refreshBinding(church)
  void standing.then((now) => now ?? leaveRemovedChurch())
  return openOwnCopy(church, findPc(church, standing))
}
