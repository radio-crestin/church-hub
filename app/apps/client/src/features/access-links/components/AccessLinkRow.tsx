import { Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ConfirmDelete, useCopyLink } from '~/features/shared-screens'
import { Button } from '~/ui/button/Button'
import type { AccessLinkInfo } from '../types'

interface AccessLinkRowProps {
  link: AccessLinkInfo
  deleting: boolean
  onDelete: () => void
}

/** When a cloud link's device last reached the cloud; never, for one not opened yet. */
function useLastUse() {
  const { t, i18n } = useTranslation('settings')
  return (link: AccessLinkInfo) => {
    if (link.kind !== 'cloud') return null
    if (link.lastSeenAt === null) return t('sections.sharing.access.notUsedYet')
    return t('sections.sharing.access.lastUsed', {
      date: new Date(link.lastSeenAt).toLocaleDateString(i18n.language, {
        day: 'numeric',
        month: 'short',
      }),
    })
  }
}

/** One access link: who it signs in as, for whom, where it works; copy and delete. */
export function AccessLinkRow({
  link,
  deleting,
  onDelete,
}: AccessLinkRowProps) {
  const { t, i18n } = useTranslation('settings')
  const copy = useCopyLink()
  const lastUse = useLastUse()
  const date = (epochMs: number) =>
    new Date(epochMs).toLocaleDateString(i18n.language, {
      day: 'numeric',
      month: 'short',
    })
  const meta = [
    t(`sections.sharing.access.kind.${link.kind}`),
    t('sections.sharing.access.createdOn', { date: date(link.createdAt) }),
    lastUse(link),
  ].filter(Boolean)

  return (
    <li
      data-testid="access-link"
      data-link-id={link.id}
      className="flex min-h-12 items-center gap-2 py-1.5"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm text-fg-body sm:truncate">
          {link.userName}
          {link.name && <span className="text-fg-hint"> · {link.name}</span>}
        </p>
        <p className="text-xs text-fg-hint tabular-nums sm:truncate">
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
      <ConfirmDelete
        deleting={deleting}
        onDelete={onDelete}
        testId="access-link-delete"
      />
    </li>
  )
}
