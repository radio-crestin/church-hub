import { hasChurchPc } from '~/features/app-runtime'
import { usePermissions } from '~/provider/permissions-provider'

/** Whether this person may chat, and the church computer that keeps the messages is here. */
export function useCanUseChat(): boolean {
  const { hasPermission } = usePermissions()
  return hasChurchPc() && hasPermission('chat.use')
}
