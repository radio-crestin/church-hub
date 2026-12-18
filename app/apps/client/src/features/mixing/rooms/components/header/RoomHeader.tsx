import {
  CircleAlert,
  MapPin,
  Pencil,
  Speaker,
  Star,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ActionMenu } from '~/ui/menu'
import { DeleteRoomModal } from './DeleteRoomModal'
import { RoomFormDialog } from './RoomFormDialog'
import { MixingNotice } from '../../../components/MixingNotice'
import { useAddItem } from '../../hooks/useAddItem'
import { useRoomAction } from '../../hooks/useRoomAction'
import type { Room, RoomItem } from '../../types'
import { roomSizeLabel } from '../../utils/roomSizeLabel'

interface RoomHeaderProps {
  room: Room & { active: boolean }
  /** Only room to keep: it can't be deleted. */
  isLast: boolean
  canSetup: boolean
  onAdded: (item: RoomItem) => void
  onDeleted: () => void
  editing: boolean
  setEditing: (editing: boolean) => void
}

/** The room's name and size, and what can be done to it. */
export function RoomHeader({
  room,
  isLast,
  canSetup,
  onAdded,
  onDeleted,
  editing,
  setEditing,
}: RoomHeaderProps) {
  const { t, i18n } = useTranslation('mixing')
  const [deleting, setDeleting] = useState(false)
  const add = useAddItem(room, onAdded)
  const update = useRoomAction<object>('room_update')
  const size = roomSizeLabel(room, i18n.language)
  const error = add.error ?? update.error?.message

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2
            className="truncate text-base font-semibold text-fg"
            data-testid="room-title"
          >
            {room.name}
          </h2>
          <p className="text-xs tabular-nums text-fg-hint">
            {[size, room.active ? t('rooms.list.active') : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        {canSetup && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="max-md:h-11"
              onClick={() => setEditing(true)}
              data-testid="room-edit"
            >
              <Pencil aria-hidden strokeWidth={1.5} className="h-4 w-4" />
              {t('rooms.actions.edit')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="max-md:h-11"
              onClick={add.addSpeaker}
              disabled={add.pending}
              data-testid="room-add-speaker"
            >
              <Speaker aria-hidden strokeWidth={1.5} className="h-4 w-4" />
              {t('rooms.actions.addSpeaker')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="max-md:h-11"
              onClick={add.addMic}
              disabled={add.pending}
              data-testid="room-add-mic"
            >
              <MapPin aria-hidden strokeWidth={1.5} className="h-4 w-4" />
              {t('rooms.actions.addMic')}
            </Button>
            <ActionMenu
              label={t('rooms.actions.more')}
              testId="room-more"
              items={[
                {
                  id: 'use',
                  label: t('rooms.actions.use'),
                  description: t('rooms.actions.useHint'),
                  icon: (
                    <Star aria-hidden strokeWidth={1.5} className="h-4 w-4" />
                  ),
                  disabled: room.active,
                  onSelect: () =>
                    update.mutate({ roomId: room.id, active: true }),
                  testId: 'room-use',
                },
                {
                  id: 'delete',
                  label: t('rooms.actions.delete'),
                  description: isLast
                    ? t('rooms.actions.deleteLast')
                    : undefined,
                  icon: (
                    <Trash2 aria-hidden strokeWidth={1.5} className="h-4 w-4" />
                  ),
                  disabled: isLast,
                  onSelect: () => setDeleting(true),
                  testId: 'room-delete',
                },
              ]}
            />
          </div>
        )}
      </div>
      {error && (
        <MixingNotice icon={CircleAlert} testId="room-header-error">
          {error}
        </MixingNotice>
      )}
      {editing && (
        <RoomFormDialog
          room={room}
          onClose={() => setEditing(false)}
          onSaved={() => setEditing(false)}
        />
      )}
      {deleting && (
        <DeleteRoomModal
          room={room}
          onClose={() => setDeleting(false)}
          onDeleted={onDeleted}
        />
      )}
    </div>
  )
}
