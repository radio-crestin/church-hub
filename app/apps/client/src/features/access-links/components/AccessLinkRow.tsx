import { Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useCopyLink } from '~/features/shared-screens'
import { Button } from '~/ui/button/Button'
import type { AccessLinkInfo } from '../types'

interface AccessLinkRowProps {
  link: AccessLinkInfo
  deleting: boolean
  onDelete: () => void
}

/** One access link: who it signs in as, for whom, where it works; copy and delete. */
export function AccessLinkRow({
  link,
  deleting,
  onDelete,
}: AccessLinkRowProps) {
  const { t, i18n } = useTranslation('settings')
  const copy = useCopyLink()
  const date = (epochMs: number) =>
    new Date(epochMs).toLocaleDateString(i18n.language, {
      day: 'numeric',
      month: 'short',
    })
  const meta = [
    t(`sections.sharing.access.kind.${link.kind}`),
    t('sections.sharing.access.createdOn', { date: date(link.createdAt) }),
    link.lastSeenAt &&
      t('sections.sharing.access.lastUsed', { date: date(link.lastSeenAt) }),
  ].filter(Boolean)

  return (
    <li
      data-testid="access-link"
      data-link-id={link.id}
      className="flex min-h-12 items-center gap-2 py-1.5"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-fg-body">
          {link.userName}
          {link.name && <span className="text-fg-hint"> · {link.name}</span>}
        </p>
        <p className="truncate text-xs text-fg-hint tabular-nums">
          {meta.join(' · ')}
        </p>
      </div>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => copy(link.url)}
        aria-label={t('sections.screens.share.copy')}
        title={t('sections.screens.share.copy')}
        data-testid="access-link-copy"
        className="max-sm:size-11"
      >
        <Copy size={14} strokeWidth={1.75} />
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={onDelete}
        disabled={deleting}
        data-testid="access-link-delete"
        className="max-sm:h-11"
      >
        {t('sections.screens.share.delete')}
      </Button>
    </li>
  )
}
