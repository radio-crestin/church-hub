import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useChatIdentity } from '../../hooks/useChatIdentity'
import { useChatRooms } from '../../hooks/useChatRooms'
import type { ChatRoom } from '../../types'
import { writeChatRoomChoice } from '../../utils/chatRoomChoice'
import { isPageInView } from '../../utils/isPageInView'
import { isRoomOnScreen } from '../../utils/roomsOnScreen'
import { readChatNotifySettings } from '../service/chatNotifySettings'
import { showSystemNotification } from '../service/systemNotifications'

/** A room's newest message id, by room: what was already told of. */
type Known = Map<number, number>

/**
 * Tells of a new message from someone else, in a room nobody here is
 * looking at: by the system when the page is out of view and allowed to,
 * else in the app, with a way to open the room. Never for this person's own
 * messages, nor with this device's notifications off.
 */
export function useChatNotifications(): void {
  const { t } = useTranslation('chat')
  const { showToast } = useToast()
  const navigate = useNavigate()
  const { data: rooms } = useChatRooms()
  const { isMine } = useChatIdentity()
  const known = useRef<Known | null>(null)

  useEffect(() => {
    if (!rooms) return
    const before = known.current
    known.current = new Map(rooms.map((room) => [room.id, room.last?.id ?? 0]))
    // The first list is what was there already: nothing new in it.
    if (!before || !readChatNotifySettings().enabled) return
    const open = (room: ChatRoom) => {
      writeChatRoomChoice(room.id)
      void navigate({ to: '/chat' })
    }
    for (const room of rooms) {
      const last = room.last
      if (!last || last.id <= (before.get(room.id) ?? 0)) continue
      if (isMine(last) || isRoomOnScreen(room.id)) continue
      const sender =
        last.senderName ||
        (last.senderId === null ? t('controlRoom') : t('member'))
      const from = last.guest ? t('notify.fromGuest', { sender }) : sender
      const body = last.proposalId
        ? t('notify.proposal', { sender: from, title: last.text })
        : t('notify.body', { sender: from, text: last.text })
      const shown =
        !isPageInView() &&
        showSystemNotification({
          roomId: room.id,
          title: t('notify.title', { room: room.name }),
          body,
          silent: !readChatNotifySettings().sound,
          onClick: () => open(room),
        })
      if (!shown) {
        showToast(`${room.name} · ${body}`, 'info', {
          action: { label: t('notify.open'), onClick: () => open(room) },
        })
      }
    }
  }, [rooms, isMine, navigate, showToast, t])
}
