import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { CHAT_QUERY_KEY } from '~/features/chat/constants'
import { usePermissions } from '~/provider/permissions-provider'
import { startCloudChat, subscribeCloudChat } from '../service/cloudChatStore'
import { readCloudChatTarget } from '../service/readCloudChatTarget'

/**
 * On a joined device running the church in its browser (the PC is off),
 * follows the church's encrypted cloud chat log for a user who may chat,
 * and has the chat's queries asked again when it changes. Shows nothing.
 */
export function CloudChatSync() {
  const queryClient = useQueryClient()
  const { hasPermission } = usePermissions()
  const mayChat = hasPermission('chat.use')
  useEffect(() => {
    if (!mayChat) return
    const target = readCloudChatTarget()
    if (!target) return
    startCloudChat(target)
    return subscribeCloudChat(() => {
      void queryClient.invalidateQueries({ queryKey: CHAT_QUERY_KEY })
    })
  }, [mayChat, queryClient])
  return null
}
