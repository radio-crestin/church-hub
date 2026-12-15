import { Eraser, Link2, Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ActionMenu } from '~/ui/menu'

/** What the room's menu opens. */
export type ChatRoomAction = 'rename' | 'share' | 'clear' | 'delete'

interface ChatRoomMenuProps {
  onAction: (action: ChatRoomAction) => void
  /** The last room can't be deleted. */
  canDelete: boolean
}

const ICONS = { rename: Pencil, share: Link2, clear: Eraser, delete: Trash2 }

/** The open room's actions, for those who manage the chat. */
export function ChatRoomMenu({ onAction, canDelete }: ChatRoomMenuProps) {
  const { t } = useTranslation('chat')
  const items = (['rename', 'share', 'clear', 'delete'] as const).map(
    (action) => {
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
  return (
    <ActionMenu
      items={items}
      label={t('rooms.actions')}
      testId="chat-room-menu"
    />
  )
}
