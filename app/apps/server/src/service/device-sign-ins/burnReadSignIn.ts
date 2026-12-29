import { keepAsOldSignIn } from './deviceSignIns'
import { createLogger } from '../../utils/logger'
import { getUserByToken } from '../users'
import { replaceUserToken } from '../users/replaceUserToken'

const logger = createLogger('device-sign-ins')

/**
 * An account's code crossed the network readable (a link written by hand, a
 * cookie sent to the open address): it counts as one from before the network
 * was encrypted from now on, which never opens a terminal, and the account
 * gets a new one.
 */
export async function burnReadSignIn(token: string): Promise<void> {
  const user = await getUserByToken(token)
  if (!user) return
  keepAsOldSignIn(user.id)
  replaceUserToken(user.id)
  logger.warning(`User ${user.id}'s code crossed the network in the open`)
}
