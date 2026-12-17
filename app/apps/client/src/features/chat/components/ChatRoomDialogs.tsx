import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { ChatLinkModal } from './ChatLinkModal'
import type { ChatRoomAction } from './ChatRoomMenu'
import { ChatRoomNameModal } from './ChatRoomNameModal'
import { useManageChatRoom } from '../hooks/useManageChatRoom'
import type { ChatRoom } from '../types'

const logger = createLogger('chat')

/** A dialog the room controls opened: one of the room's, or a new room. */
export type ChatRoomDialog = ChatRoomAction | 'new'

interface ChatRoomDialogsProps {
  dialog: ChatRoomDialog | null
  room: ChatRoom
  onClose: () => void
}

/** The dialog for what was asked: name a room, share, clear or delete it. */
export function ChatRoomDialogs({
  dialog,
  room,
  onClose,
}: ChatRoomDialogsProps) {
  const { t } = useTranslation('chat')
  const { showToast } = useToast()
  const { save, clear, remove } = useManageChatRoom()

  /** Runs a change, closing on success; a failure says so and stays open. */
  const run = async (change: () => Promise<unknown>, failed: string) => {
    try {
      await change()
      onClose()
    } catch (error) {
      logger.error(`Chat room change failed: ${failed}`, error)
      showToast(t(failed), 'error')
    }
  }

  if (dialog === 'new' || dialog === 'rename') {
    return (
      <ChatRoomNameModal
        current={dialog === 'rename' ? room.name : undefined}
        isSaving={save.isPending}
        onCancel={onClose}
        onSave={(name) =>
          run(
            () =>
              save.mutateAsync({
                id: dialog === 'rename' ? room.id : undefined,
                name,
              }),
            'rooms.errors.save',
          )
        }
      />
    )
  }
  if (dialog === 'share') return <ChatLinkModal room={room} onClose={onClose} />
  const clearing = dialog === 'clear'
  const confirm = clearing ? 'rooms.clearConfirm' : 'rooms.deleteConfirm'
  return (
    <ConfirmModal
      isOpen={dialog === 'clear' || dialog === 'delete'}
      title={t(`${confirm}.title`, { name: room.name })}
      message={t(`${confirm}.message`)}
      confirmLabel={t(clearing ? 'rooms.clear' : 'rooms.delete')}
      variant="danger"
      testId="chat-room-confirm"
      isLoading={clear.isPending || remove.isPending}
      onCancel={onClose}
      onConfirm={() =>
        clearing
          ? run(() => clear.mutateAsync(room.id), 'rooms.errors.clear')
          : run(() => remove.mutateAsync(room.id), 'rooms.errors.delete')
      }
    />
  )
}
