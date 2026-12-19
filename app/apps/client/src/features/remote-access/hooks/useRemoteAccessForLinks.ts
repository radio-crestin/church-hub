import { createLogger } from '~/utils/logger'
import { useRemoteAccess } from './useRemoteAccess'

const logger = createLogger('remote-access')

/**
 * A link that works from anywhere (an invite) needs "Access from anywhere":
 * with it off, a phone opening the link can't reach this computer. Making
 * such a link turns it on first, so the link the computer hands out works.
 */
export function useRemoteAccessForLinks() {
  const { remoteAccess, turnOn, isSaving } = useRemoteAccess()
  const isOff = remoteAccess?.enabled === false

  const turnOnIfOff = async () => {
    if (!isOff) return
    try {
      await turnOn()
    } catch (error) {
      // The link still works through the cloud, without the live computer.
      logger.warn('Access from anywhere not turned on for the link', error)
    }
  }

  return { isOff, turnOnIfOff, isTurningOn: isSaving }
}
