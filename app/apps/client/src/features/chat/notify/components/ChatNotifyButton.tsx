import { Bell, BellOff } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ChatNotifyModal } from './ChatNotifyModal'
import { useChatNotifySettings } from '../hooks/useChatNotifySettings'

/** Opens this device's message notifications; its icon says whether they are on. */
export function ChatNotifyButton() {
  const { t } = useTranslation('chat')
  const { settings } = useChatNotifySettings()
  const [open, setOpen] = useState(false)
  const Icon = settings.enabled ? Bell : BellOff
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('notify.settingsTitle')}
        title={t('notify.settingsTitle')}
        data-testid="chat-notify-button"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-focus max-lg:h-11 max-lg:w-11"
      >
        <Icon size={16} strokeWidth={1.5} />
      </button>
      {open && <ChatNotifyModal onClose={() => setOpen(false)} />}
    </>
  )
}
