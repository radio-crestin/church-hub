import { Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { OpenLinkButton } from './OpenLinkButton'
import { useCopyLink } from '../hooks/useCopyLink'
import type { SharedScreenInfo } from '../types'

interface SharedScreenLinkRowProps {
  link: SharedScreenInfo
  revoking: boolean
  onRevoke: () => void
}

/** One live link: when it expires, how many watch it, copy, open and revoke. */
export function SharedScreenLinkRow({
  link,
  revoking,
  onRevoke,
}: SharedScreenLinkRowProps) {
  const { t, i18n } = useTranslation('settings')
  const copy = useCopyLink()
  const expires =
    link.expiresAt === null
      ? t('sections.screens.share.noExpiry')
      : t('sections.screens.share.expires', {
          time: new Date(link.expiresAt).toLocaleString(i18n.language, {
            weekday: 'short',
            hour: '2-digit',
            minute: '2-digit',
          }),
        })

  return (
    <li
      data-testid="share-screen-link"
      className="flex min-h-11 items-center gap-2 py-1"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-fg-body">{expires}</p>
        <p
          className="text-xs text-fg-hint tabular-nums"
          data-testid="share-screen-viewers"
        >
          {t('sections.screens.share.watching', { count: link.viewers })}
        </p>
      </div>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => copy(link.url)}
        aria-label={t('sections.screens.share.copy')}
        title={t('sections.screens.share.copy')}
        className="max-sm:size-11"
      >
        <Copy size={14} strokeWidth={1.75} />
      </Button>
      <OpenLinkButton url={link.url} compact className="max-sm:size-11" />
      <Button
        variant="outline"
        size="sm"
        onClick={onRevoke}
        disabled={revoking}
        className="max-sm:h-11"
      >
        {t('sections.screens.share.revoke')}
      </Button>
    </li>
  )
}
