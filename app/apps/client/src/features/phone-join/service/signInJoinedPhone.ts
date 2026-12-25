import { deviceLogin } from '~/features/public-app/service/deviceLogin'
import { setStoredUserToken } from '~/service/api-url'
import { createLogger } from '~/utils/logger'
import { joinedDevice } from './joinedDevice'

const logger = createLogger('phone-join')

/**
 * A phone joined by an invite signs in on the church computer at start,
 * with its device token, as the web app does: the computer keeps the
 * session in memory, and checks the device still stands. Through the
 * tunnel, once reachComputer opened it; a refusal leaves the phone
 * signed out, which asks it to connect again. Only a phone whose church
 * the cloud couldn't name (findJoinedChurch); else startPhoneChurch.
 */
export async function signInJoinedPhone(apiUrl: string): Promise<void> {
  const token = joinedDevice(apiUrl)?.token
  if (!token) return
  try {
    const send = (request: Request) => window.fetch(request)
    setStoredUserToken(await deviceLogin(send, token))
  } catch (error) {
    logger.warn('The church computer did not sign this phone in', error)
  }
}
