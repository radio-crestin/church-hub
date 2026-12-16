import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { CHAT_NAME_MAX_LENGTH } from '../constants'

interface ChatRoomNameModalProps {
  /** The room's name when renaming; none when making a room. */
  current?: string
  isSaving: boolean
  onSave: (name: string) => void
  onCancel: () => void
}

/** Names a new room, or renames one. */
export function ChatRoomNameModal({
  current,
  isSaving,
  onSave,
  onCancel,
}: ChatRoomNameModalProps) {
  const { t } = useTranslation('chat')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(current ?? '')
  const trimmed = name.trim()
  const renaming = current !== undefined

  useEffect(() => dialogRef.current?.showModal(), [])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (trimmed && !isSaving) onSave(trimmed)
  }

  return (
    <dialog
      ref={dialogRef}
      data-testid="chat-room-name-modal"
      aria-labelledby="chat-room-name-title"
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-line bg-panel p-0 shadow-popover backdrop:bg-black/50"
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
    >
      <form onSubmit={submit} className="flex flex-col gap-4 p-5">
        <h2
          id="chat-room-name-title"
          className="text-base font-semibold text-fg"
        >
          {t(renaming ? 'rooms.renameTitle' : 'rooms.new')}
        </h2>
        <label className="flex flex-col gap-1.5 text-sm text-fg-label">
          {t('rooms.nameLabel')}
          <Input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={CHAT_NAME_MAX_LENGTH}
            placeholder={t('rooms.namePlaceholder')}
            data-testid="chat-room-name-input"
            className="max-md:h-11"
          />
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            {t('common:buttons.cancel')}
          </Button>
          <Button
            type="submit"
            disabled={!trimmed || isSaving}
            data-testid="chat-room-name-save"
          >
            {t(renaming ? 'common:buttons.save' : 'rooms.create')}
          </Button>
        </div>
      </form>
    </dialog>
  )
}
