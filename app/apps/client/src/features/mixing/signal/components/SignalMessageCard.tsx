import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { SignalMessage } from '../types'

const ICONS = { info: Info, ok: CircleCheck, warn: CircleAlert }

/**
 * The sound desk's latest word to the person at the mic: Church Hub's own
 * (shown in this phone's language) or the agent's text. The tone shows in its
 * icon's shape, in grey: colour has no job here.
 */
export function SignalMessageCard({ message }: { message: SignalMessage }) {
  const { t, i18n } = useTranslation('mixing')
  const Icon = ICONS[message.tone]
  const known =
    message.key && i18n.exists(`mixing:signal.messages.${message.key}`)
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="signal-message"
      data-tone={message.tone}
      className="flex gap-3 rounded-xl border border-line bg-panel p-3.5"
    >
      <Icon
        aria-hidden="true"
        className="mt-0.5 size-5 shrink-0 text-fg-label"
        strokeWidth={1.5}
      />
      <div className="min-w-0">
        <p className="text-xs text-fg-hint">{t('signal.messageFrom')}</p>
        <p className="text-base text-fg-body">
          {known
            ? t(`signal.messages.${message.key}`, message.values ?? {})
            : message.text}
        </p>
      </div>
    </div>
  )
}
