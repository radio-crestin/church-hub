import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CountBadge } from '~/ui/badge'
import type { ChatRoom } from '../types'

interface ChatGroupListProps {
  rooms: ChatRoom[]
  activeId: number
  onSelect: (roomId: number) => void
  /** With chat.manage: a new group. */
  onNew: (() => void) | null
}

/**
 * The groups down the side of Messages on a wider screen, each with what is
 * unread: every group in sight, one click away.
 */
export function ChatGroupList({
  rooms,
  activeId,
  onSelect,
  onNew,
}: ChatGroupListProps) {
  const { t } = useTranslation('chat')
  return (
    <nav
      aria-label={t('rooms.label')}
      className="flex min-h-0 w-56 shrink-0 flex-col gap-2 border-r border-line pr-3"
    >
      <div className="flex h-8 items-center justify-between pl-2">
        <h2 className="text-sm font-medium text-fg-label">
          {t('rooms.label')}
        </h2>
        {onNew && (
          <button
            type="button"
            onClick={onNew}
            aria-label={t('rooms.new')}
            title={t('rooms.new')}
            data-testid="chat-room-new"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Plus size={16} strokeWidth={1.5} />
          </button>
        )}
      </div>
      <div
        role="tablist"
        aria-orientation="vertical"
        aria-label={t('rooms.label')}
        className="flex min-h-0 flex-col gap-0.5 overflow-y-auto"
      >
        {rooms.map((room) => {
          const isActive = room.id === activeId
          return (
            <button
              key={room.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`chat-room-tab-${room.id}`}
              onClick={() => onSelect(room.id)}
              className={`flex min-h-9 items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                isActive
                  ? 'bg-selected font-medium text-fg'
                  : 'text-fg-label hover:bg-hover hover:text-fg'
              }`}
            >
              <span className="min-w-0 flex-1 truncate">{room.name}</span>
              <CountBadge
                count={room.unread}
                label={t('rooms.unread', { count: room.unread })}
                testId="chat-room-unread"
              />
            </button>
          )
        })}
      </div>
    </nav>
  )
}
