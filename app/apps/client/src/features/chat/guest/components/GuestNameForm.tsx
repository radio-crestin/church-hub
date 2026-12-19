import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { CHAT_NAME_MAX_LENGTH } from '../../constants'

interface GuestNameFormProps {
  roomName: string
  initial: string
  onJoin: (name: string) => void
}

/** The name the guest writes under, asked before they join the room. */
export function GuestNameForm({
  roomName,
  initial,
  onJoin,
}: GuestNameFormProps) {
  const { t } = useTranslation('chat')
  const [name, setName] = useState(initial)
  const trimmed = name.trim()
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (trimmed) onJoin(trimmed)
  }
  return (
    <form
      onSubmit={submit}
      data-testid="chat-guest-name-form"
      className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 px-4"
    >
      <div>
        <h1 className="text-lg font-semibold text-fg">
          {t('guest.joinTitle', { room: roomName })}
        </h1>
        <p className="mt-1 text-sm text-fg-label">{t('guest.joinHint')}</p>
      </div>
      <label className="flex flex-col gap-1.5 text-sm text-fg-label">
        {t('guest.nameLabel')}
        <Input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={CHAT_NAME_MAX_LENGTH}
          autoComplete="name"
          data-testid="chat-guest-name"
          className="max-md:h-11"
        />
      </label>
      <Button
        type="submit"
        size="lg"
        disabled={!trimmed}
        data-testid="chat-guest-join"
      >
        {t('guest.join')}
      </Button>
    </form>
  )
}
