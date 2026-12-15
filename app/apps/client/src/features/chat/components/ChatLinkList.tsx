import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { ChatLink } from '../types'

interface ChatLinkListProps {
  links: ChatLink[]
  isRevoking: boolean
  onRevoke: (linkId: string) => void
}

/** A room's guest links that stand: when each was made and ends, and revoking it. */
export function ChatLinkList({
  links,
  isRevoking,
  onRevoke,
}: ChatLinkListProps) {
  const { t, i18n } = useTranslation('chat')
  const date = (time: number) =>
    new Intl.DateTimeFormat(i18n.language, {
      day: 'numeric',
      month: 'long',
    }).format(time)
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-fg">{t('link.active')}</h3>
      {links.length === 0 ? (
        <p className="text-sm text-fg-hint">{t('link.none')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {links.map((link) => (
            <li
              key={link.id}
              data-testid="chat-link"
              className="flex items-center gap-3 py-2"
            >
              <span className="min-w-0 flex-1 text-sm text-fg-label">
                {t('link.period', {
                  made: date(link.createdAt),
                  ends: date(link.expiresAt),
                })}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={isRevoking}
                onClick={() => onRevoke(link.id)}
                data-testid="chat-link-revoke"
                className="max-md:h-11"
              >
                {t('link.revoke')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
