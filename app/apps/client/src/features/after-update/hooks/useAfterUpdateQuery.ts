import { useQuery } from '@tanstack/react-query'

import { isLocalhost } from '~/config'
import { useIsStandalone } from '~/hooks/useIsStandalone'
import { usePermissions } from '~/provider/permissions-provider'
import { getAfterUpdate } from '../service/afterUpdateApi'

export const AFTER_UPDATE_KEY = ['after-update']

/**
 * The server's account of the last update. Asked only for an administrator
 * on the church computer, in the app's own window (not one of its pages
 * popped out).
 */
export function useAfterUpdateQuery(refetchInterval: number | false = false) {
  const { isApp } = usePermissions()
  const isStandalone = useIsStandalone()
  return useQuery({
    queryKey: AFTER_UPDATE_KEY,
    queryFn: getAfterUpdate,
    enabled: isApp && isLocalhost() && !isStandalone,
    refetchInterval,
  })
}
