import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { useRoomAction } from '../../hooks/useRoomAction'
import type { Room } from '../../types'

interface DeleteRoomModalProps {
  room: Room
  isOpen: boolean
  onClose: () => void
  onDeleted: () => void
}

/** Deleting a room with its pictures, measurements and memory, once asked. */
export function DeleteRoomModal({
  room,
  isOpen,
  onClose,
  onDeleted,
}: DeleteRoomModalProps) {
  const { t } = useTranslation('mixing')
  const remove = useRoomAction<object>('room_delete')
  return (
    <ConfirmModal
      isOpen={isOpen}
      title={t('rooms.confirmDelete.title')}
      message={
        remove.error?.message ??
        t('rooms.confirmDelete.message', { room: room.name })
      }
      confirmLabel={t('rooms.confirmDelete.confirm')}
      variant="danger"
      isLoading={remove.isPending}
      onConfirm={() =>
        remove.mutate(
          { roomId: room.id, confirm: true },
          {
            onSuccess: () => {
              onClose()
              onDeleted()
            },
          },
        )
      }
      onCancel={onClose}
      testId="room-delete-confirm"
    />
  )
}
