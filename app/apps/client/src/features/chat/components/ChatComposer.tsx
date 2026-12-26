import { SendHorizontal } from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { holdUnsaved } from '~/features/app-runtime/service/unsavedText'
import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { CHAT_MESSAGE_MAX_LENGTH } from '../constants'

interface ChatComposerProps {
  /** Resolves whether it was sent: the line is cleared only then. */
  onSend: (text: string) => Promise<boolean>
  isSending: boolean
}

/** One line to write a message; Enter or Send sends it. */
export function ChatComposer({ onSend, isSending }: ChatComposerProps) {
  const { t } = useTranslation('chat')
  const [text, setText] = useState('')
  const message = text.trim()
  const isWriting = message !== ''

  // Starting over on another server waits until it is sent (startOver).
  useEffect(() => (isWriting ? holdUnsaved() : undefined), [isWriting])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!message || isSending) return
    if (await onSend(message)) setText('')
  }

  return (
    <form
      onSubmit={submit}
      data-testid="chat-composer"
      className="flex items-center gap-2"
    >
      <Input
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={CHAT_MESSAGE_MAX_LENGTH}
        placeholder={t('composer.placeholder')}
        aria-label={t('composer.label')}
        data-testid="chat-input"
        className="max-md:h-11"
      />
      <Button
        type="submit"
        disabled={!message || isSending}
        data-testid="chat-send"
        className="shrink-0 max-md:h-11"
      >
        <SendHorizontal size={16} strokeWidth={1.5} />
        <span>{t('composer.send')}</span>
      </Button>
    </form>
  )
}
