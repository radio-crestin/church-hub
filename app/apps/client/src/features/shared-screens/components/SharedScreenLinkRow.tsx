import { Copy, Eye } from 'lucide-react'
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
      className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 py-1"
    >
      <span className="flex-1 min-w-0 text-sm text-fg-body">{expires}</span>
      <span
        className="flex items-center gap-1 text-xs text-fg-hint tabular-nums"
        data-testid="share-screen-viewers"
      >
        <Eye size={14} strokeWidth={1.75} aria-hidden />
        {t('sections.screens.share.watching', { count: link.viewers })}
      </span>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="icon"
          onClick={() => copy(link.url)}
          aria-label={t('sections.screens.share.copy')}
        >
          <Copy size={14} strokeWidth={1.75} />
        </Button>
        <OpenLinkButton url={link.url} compact />
        <Button
          variant="outline"
          size="sm"
          onClick={onRevoke}
          disabled={revoking}
        >
          {t('sections.screens.share.revoke')}
        </Button>
      </div>
    </li>
  )
}
