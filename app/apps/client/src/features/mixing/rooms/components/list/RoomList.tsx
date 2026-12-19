import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { RoomListItem } from './RoomListItem'
import type { RoomSummary } from '../../types'

interface RoomListProps {
  rooms: RoomSummary[]
  value: string | undefined
  onChange: (roomId: string) => void
  onCreate: () => void
  canSetup: boolean
}

/** The church's rooms: a column on a wide screen, a row of chips on a phone. */
export function RoomList({
  rooms,
  value,
  onChange,
  onCreate,
  canSetup,
}: RoomListProps) {
  const { t } = useTranslation('mixing')
  return (
    <nav
      aria-label={t('rooms.list.label')}
      className="flex min-w-0 items-center gap-2 lg:w-60 lg:shrink-0 lg:flex-col lg:items-stretch lg:rounded-xl lg:border lg:border-line lg:bg-panel lg:p-2"
      data-testid="room-list"
    >
      <ul className="scrollbar-thin flex min-w-0 flex-1 gap-2 overflow-x-auto lg:flex-none lg:flex-col lg:gap-0.5 lg:overflow-y-auto">
        {rooms.map((room) => (
          <li key={room.id} className="shrink-0">
            <RoomListItem
              room={room}
              selected={room.id === value}
              onSelect={() => onChange(room.id)}
            />
          </li>
        ))}
      </ul>
      {canSetup && (
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 max-md:h-11 lg:justify-start"
          onClick={onCreate}
          data-testid="room-create"
        >
          <Plus aria-hidden strokeWidth={1.5} className="h-4 w-4" />
          {t('rooms.list.new')}
        </Button>
      )}
    </nav>
  )
}
