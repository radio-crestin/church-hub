import { usePermissions } from '~/provider/permissions-provider'
import { useCanUseChat } from './useCanUseChat'

/** Whether this person may clear rooms, make, rename and delete them, and share them with guests. */
export function useCanManageChat(): boolean {
  const { hasPermission } = usePermissions()
  return useCanUseChat() && hasPermission('chat.manage')
}
