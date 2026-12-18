import { hasChurchPc } from '~/features/app-runtime'
import { usePermissions } from '~/provider/permissions-provider'
import { useCanUseChat } from './useCanUseChat'

/**
 * Whether this person may clear rooms, make, rename and delete them, and
 * share them with guests: on the church computer only (it keeps the rooms).
 */
export function useCanManageChat(): boolean {
  const { hasPermission } = usePermissions()
  return useCanUseChat() && hasChurchPc() && hasPermission('chat.manage')
}
