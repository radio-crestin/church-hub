import { trustedBackendUrl } from '~/features/app-links/service/trustedBackendUrl'
import {
  type ChurchBinding,
  saveChurchBinding,
} from '~/features/public-app/service/churchBinding'
import { CURRENT_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'
import { fetchDeviceByRoom } from '~/features/public-app/service/fetchFoundDevice'
import { getStoredComputer } from '~/service/api-url'
import { createLogger } from '~/utils/logger'
import { settleWithin } from '~/utils/settleWithin'
import { type JoinedDevice, keepJoinedDevice } from './joinedDevice'

const logger = createLogger('phone-join')

/** The start waits this long for the answer, then looks for the computer alone. */
const ANSWERS_MS = 5000

/**
 * The church of a phone that joined before the app kept it (v0.1.118 and
 * older): it knows only its computer's room and the invite's token, and
 * Church Hub Cloud finds the church by them, so the phone opens with the
 * computer off too. Kept for the next starts. Null when the cloud can't say.
 */
export async function findJoinedChurch(
  device: JoinedDevice,
): Promise<ChurchBinding | null> {
  const pairing = getStoredComputer()?.pairing
  if (!pairing) return null
  const { token } = device
  const serviceUrl = trustedBackendUrl(pairing.relay) ?? CURRENT_BACKEND_URL
  try {
    const found = await settleWithin(
      fetchDeviceByRoom({ serviceUrl, room: pairing.room, token }),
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
