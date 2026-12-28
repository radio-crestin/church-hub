import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { useAppUpdate } from '~/features/app-update/hooks/useAppUpdate'
import { usePermissions } from '~/provider/permissions-provider'
import { isTauri } from '~/utils/isTauri'
import { NOTIFICATION_PERMISSION } from '../notificationPermission'
import {
  NOTIFICATIONS_QUERY_KEY,
  recordAppUpdate,
} from '../service/notificationsApi'

/**
 * Checks for a new app version (at start, then periodically) and puts each
 * new one in the notifications. Only the desktop app can install one, and
 * only who may act on it records it.
 */
export function useRecordAppUpdate(): void {
  const queryClient = useQueryClient()
  const { hasPermission } = usePermissions()
  const mayRecord = hasPermission(NOTIFICATION_PERMISSION['app-update'])
  const { updateInfo } = useAppUpdate()
  const version = updateInfo?.hasUpdate ? updateInfo.latestVersion : null
  const movesToAppleSilicon = !!updateInfo?.movesToAppleSilicon

  useEffect(() => {
    if (!version || !isTauri() || !mayRecord) return
    void recordAppUpdate(version, movesToAppleSilicon).then(() =>
      queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY }),
    )
  }, [version, movesToAppleSilicon, queryClient, mayRecord])
}
