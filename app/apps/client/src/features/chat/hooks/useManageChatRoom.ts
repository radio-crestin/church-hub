import { useMutation, useQueryClient } from '@tanstack/react-query'

import { CHAT_QUERY_KEY, chatMessagesQueryKey } from '../constants'
import { clearChatRoom } from '../service/clearChatRoom'
import { deleteChatRoom } from '../service/deleteChatRoom'
import { saveChatRoom } from '../service/saveChatRoom'
import { writeChatRoomChoice } from '../utils/chatRoomChoice'

/**
 * Making, renaming, clearing and deleting rooms (chat.manage). Each shows
 * at once here; the others hear it with the `chat_changed` ping.
 */
export function useManageChatRoom() {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: CHAT_QUERY_KEY })
  return {
    save: useMutation({
      mutationFn: saveChatRoom,
      onSuccess: (room) => {
        writeChatRoomChoice(room.id)
        return refresh()
      },
    }),
    clear: useMutation({
      mutationFn: clearChatRoom,
      onSuccess: (_, roomId) => {
        queryClient.setQueryData(chatMessagesQueryKey(roomId), [])
        return refresh()
      },
    }),
    remove: useMutation({ mutationFn: deleteChatRoom, onSuccess: refresh }),
  }
}
