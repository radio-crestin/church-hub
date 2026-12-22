import { useEffect, useRef } from 'react'

import { usePermissions } from '~/provider/permissions-provider'
import { createLogger } from '~/utils/logger'
import { useRemoteAccess } from './useRemoteAccess'

const logger = createLogger('remote-access')

/**
 * Remote access for the page that shows the code phones scan: on by default,
 * as making an invite turns it on. It is turned on as the page opens, never
 * at launch, and only while nobody chose: turned off by hand, it stays off.
 */
export function useRemoteAccessByDefault() {
  const { hasPermission } = usePermissions()
  const { remoteAccess, isFresh, turnOn } = useRemoteAccess()
  const asked = useRef(false)
  // Fresh only: another window may have turned it off since the cached answer.
  const turnsOn =
    isFresh && remoteAccess?.chosen === false && hasPermission('users.edit')

  useEffect(() => {
    if (!turnsOn || asked.current) return
    asked.current = true
    turnOn().catch((error) =>
      // The code still works on the church network, and the switch says off.
      logger.warn('Access from anywhere not turned on by default', error),
    )
  }, [turnsOn, turnOn])

  return { remoteAccess }
}
