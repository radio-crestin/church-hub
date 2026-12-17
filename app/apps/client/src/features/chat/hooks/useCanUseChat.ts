import { hasChurchPc } from '~/features/app-runtime'
import { useCloudChatStatus } from '~/features/chat-cloud'
import { usePermissions } from '~/provider/permissions-provider'

/**
 * Whether this person may chat, and something keeps the messages here: the
 * church computer, or with it off the church's encrypted cloud log.
 */
export function useCanUseChat(): boolean {
  const { hasPermission } = usePermissions()
  const cloud = useCloudChatStatus() === 'on'
  return (hasChurchPc() || cloud) && hasPermission('chat.use')
}
