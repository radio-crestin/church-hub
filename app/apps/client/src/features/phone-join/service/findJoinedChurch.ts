import { churchHubBackendUrl } from '~/features/app-links/service/churchHubBackendUrl'
import {
  type ChurchBinding,
  saveChurchBinding,
} from '~/features/public-app/service/churchBinding'
import { CURRENT_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'
import { fetchDeviceByToken } from '~/features/public-app/service/fetchFoundDevice'
import { getStoredComputer } from '~/service/api-url'
import { createLogger } from '~/utils/logger'
import { settleWithin } from '~/utils/settleWithin'
import { type JoinedDevice, keepJoinedDevice } from './joinedDevice'

const logger = createLogger('phone-join')

/** The start waits this long for the answer, then looks for the computer alone. */
const ANSWERS_MS = 5000

/**
 * The church of a phone that joined before the app kept it (v0.1.118 and
 * older): Church Hub Cloud finds it by the invite's token, so the phone
 * opens with the computer off too. Kept for the next starts. Null when the
 * cloud can't say.
 */
export async function findJoinedChurch(
  device: JoinedDevice,
): Promise<ChurchBinding | null> {
  const pairing = getStoredComputer()?.pairing
  if (!pairing) return null
  const { token } = device
  const serviceUrl = churchHubBackendUrl(pairing.relay) ?? CURRENT_BACKEND_URL
  try {
    const found = await settleWithin(
      fetchDeviceByToken(serviceUrl, token),
      ANSWERS_MS,
      null,
    )
    if (!found) return null
    const church: ChurchBinding = {
      pcSignalId: pairing.room,
      relayUrl: serviceUrl,
      ...found,
      serviceUrl,
      token,
    }
    saveChurchBinding(church)
    keepJoinedDevice({ ...device, churchName: church.churchName, church })
    return church
  } catch (error) {
    logger.warn('The church this phone joined was not found', error)
    return null
  }
}
