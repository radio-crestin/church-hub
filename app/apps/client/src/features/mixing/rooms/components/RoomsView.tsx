import { DoorOpen, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useHasPermission } from '~/ui/PermissionGate'
import { RoomFormDialog } from './header/RoomFormDialog'
import { RoomList } from './list/RoomList'
import { RoomPage } from './RoomPage'
import { useRoom } from '../hooks/useRoom'
import { useRooms } from '../hooks/useRooms'

/**
 * Mixing › Settings › Rooms: the church's rooms beside the open one, the console's room
 * open at first. Editing needs mixing.setup; everyone else only looks.
 */
export function RoomsView() {
  const { t } = useTranslation('mixing')
  const canSetup = useHasPermission('mixing.setup')
  const rooms = useRooms()
  const [chosen, setChosen] = useState<string>()
  const [creating, setCreating] = useState(false)
  const list = rooms.data ?? []
  const roomId =
    list.find((room) => room.id === chosen)?.id ??
    list.find((room) => room.active)?.id ??
    list[0]?.id
  const room = useRoom(roomId)

  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row"
      data-testid="mixing-rooms"
    >
      {list.length > 0 && (
        <RoomList
          rooms={list}
          value={roomId}
          onChange={setChosen}
          onCreate={() => setCreating(true)}
          canSetup={canSetup}
        />
      )}
      {room.data && (
        <RoomPage
          key={room.data.id}
          room={room.data}
          isLast={list.length <= 1}
          canSetup={canSetup}
          onDeleted={() => setChosen(undefined)}
        />
      )}
      {rooms.isSuccess && list.length === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-line bg-panel p-8 text-center">
          <DoorOpen
            aria-hidden
            strokeWidth={1.5}
            className="h-5 w-5 text-fg-hint"
          />
          <p className="text-sm font-medium text-fg">
            {t('rooms.empty.title')}
          </p>
          <p className="max-w-sm text-sm text-fg-hint">
            {t('rooms.empty.hint')}
          </p>
          {canSetup && (
            <Button
              size="sm"
              className="max-md:h-11"
              onClick={() => setCreating(true)}
            >
              <Plus aria-hidden strokeWidth={1.5} className="h-4 w-4" />
              {t('rooms.list.new')}
            </Button>
          )}
        </div>
      )}
      {creating && (
        <RoomFormDialog
          onClose={() => setCreating(false)}
          onSaved={(created) => {
            setCreating(false)
            setChosen(created.id)
          }}
        />
      )}
    </div>
  )
}
