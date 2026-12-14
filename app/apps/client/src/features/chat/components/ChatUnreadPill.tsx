import { useTranslation } from 'react-i18next'

/** "2 new" as a quiet primary pill, like the sidebar's unread badge. */
export function ChatUnreadPill({ count }: { count: number }) {
  const { t } = useTranslation('chat')
  return (
    <span
      data-testid="chat-unread-pill"
      className="inline-flex h-[18px] items-center rounded-full bg-primary px-1.5 text-xs font-medium leading-none text-white tabular-nums"
    >
      {t('panel.unread', { count })}
    </span>
  )
}
