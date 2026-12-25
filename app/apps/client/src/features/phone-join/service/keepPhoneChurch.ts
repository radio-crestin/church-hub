import { bindingOfJoinLink } from '~/features/public-app/service/bindingOfJoinLink'
import { saveChurchBinding } from '~/features/public-app/service/churchBinding'
import type { DeviceSession } from '~/features/public-app/service/deviceLogin'
import { getStoredComputer } from '~/service/api-url'
import { createLogger } from '~/utils/logger'
import { joinedDevice, keepJoinedDevice } from './joinedDevice'
import { trustedJoinLink } from './trustedJoinLink'

const logger = createLogger('phone-join')

/**
 * A phone that joined before it could run the church by itself keeps the
 * church its computer just named, so its next start opens with the
 * computer off too (startPhoneChurch).
 */
export async function keepPhoneChurch(
  token: string,
  { id, serviceUrl }: NonNullable<DeviceSession['church']>,
): Promise<void> {
  const computer = getStoredComputer()
  const device = joinedDevice(computer?.apiUrl ?? null)
  if (!device) return
  try {
    const church = await bindingOfJoinLink(
      trustedJoinLink({
        serviceUrl,
        churchId: id,
        token,
        pcSignalId: computer?.pairing?.room ?? null,
        relayUrl: computer?.pairing?.relay ?? serviceUrl,
      }),
    )
    saveChurchBinding(church)
    keepJoinedDevice({ ...device, churchName: church.churchName, church })
  } catch (error) {
    logger.warn('The church could not be kept on this phone yet', error)
  }
}
