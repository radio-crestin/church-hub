import { Bell, Eraser, Link2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ActionMenu, type ActionMenuItem } from '~/ui/menu'

/** What the room's menu opens. */
export type ChatRoomAction = 'rename' | 'share' | 'clear' | 'delete'

interface ChatRoomMenuProps {
  onAction: (action: ChatRoomAction) => void
  /** The last room can't be deleted. */
  canDelete: boolean
  /** On a phone the menu also holds a new room and the notifications. */
  onNew?: () => void
  onNotify?: () => void
  testId: string
}

const ICONS = { rename: Pencil, share: Link2, clear: Eraser, delete: Trash2 }

/** The open room's actions, for those who manage the chat. */
export function ChatRoomMenu({
  onAction,
  canDelete,
  onNew,
  onNotify,
  testId,
}: ChatRoomMenuProps) {
  const { t } = useTranslation('chat')
  const roomItems = (['rename', 'share', 'clear', 'delete'] as const).map(
    (action): ActionMenuItem => {
      const Icon = ICONS[action]
      return {
        id: action,
        label: t(`rooms.${action}`),
        description:
          action === 'delete' && !canDelete ? t('rooms.lastRoom') : undefined,
        icon: <Icon size={16} strokeWidth={1.5} />,
        onSelect: () => onAction(action),
        disabled: action === 'delete' && !canDelete,
        testId: `chat-room-${action}`,
      }
    },
  )
  const items: ActionMenuItem[] = [
    ...(onNew
      ? [
          {
            id: 'new',
            label: t('rooms.new'),
            icon: <Plus size={16} strokeWidth={1.5} />,
            onSelect: onNew,
            testId: 'chat-room-new-item',
          },
        ]
      : []),
    ...roomItems,
    ...(onNotify
      ? [
          {
            id: 'notify',
            label: t('notify.settingsTitle'),
            icon: <Bell size={16} strokeWidth={1.5} />,
            onSelect: onNotify,
            testId: 'chat-notify-item',
          },
        ]
      : []),
  ]
  return <ActionMenu items={items} label={t('rooms.actions')} testId={testId} />
}
