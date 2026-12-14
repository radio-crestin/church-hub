import { useTranslation } from 'react-i18next'

import { QUICK_REPLY_KEYS } from '../constants'

interface ChatQuickRepliesProps {
  onReply: (text: string) => void
  disabled: boolean
}

/** The operator's one-tap answers: Ok, Coming up, Not now. */
export function ChatQuickReplies({ onReply, disabled }: ChatQuickRepliesProps) {
  const { t } = useTranslation('chat')
  return (
    <div
      role="group"
      aria-label={t('quickReplies.label')}
      className="flex flex-wrap gap-2"
    >
      {QUICK_REPLY_KEYS.map((key) => (
        <button
          key={key}
          type="button"
          disabled={disabled}
          onClick={() => onReply(t(`quickReplies.${key}`))}
          className="h-8 rounded-lg bg-field px-3 text-sm text-fg hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50 max-md:h-11"
        >
          {t(`quickReplies.${key}`)}
        </button>
      ))}
    </div>
  )
}
