import { useTranslation } from 'react-i18next'

import type { RoomSummary } from '../../types'

interface RoomListItemProps {
  room: RoomSummary
  selected: boolean
  onSelect: () => void
}

/** One room: its name, and on a wide screen what it holds; a dot marks the console's room. */
export function RoomListItem({ room, selected, onSelect }: RoomListItemProps) {
  const { t } = useTranslation('mixing')
  return (
    <button
      type="button"
      aria-current={selected || undefined}
      onClick={onSelect}
      data-testid={`room-list-${room.id}`}
      className={`flex min-h-11 w-full items-center gap-2 rounded-full border px-3 text-left text-sm transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus md:min-h-9 lg:min-h-11 lg:rounded-lg lg:border-transparent lg:px-2 ${
        selected
          ? 'border-line-strong bg-selected text-fg'
          : 'border-line text-fg-body hover:bg-hover'
      }`}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{room.name}</span>
        <span className="hidden text-xs tabular-nums text-fg-hint lg:block">
          {t('rooms.list.counts', {
            speakers: room.counts.speakers,
            mics: room.counts.micPositions,
          })}
        </span>
      </span>
      {room.active && (
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
          role="img"
          aria-label={t('rooms.list.active')}
          data-tooltip={t('rooms.list.active')}
        />
      )}
    </button>
  )
}
