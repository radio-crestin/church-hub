import { Compass, Layers, Plus, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'

interface SongVersionsSheetHeaderProps {
  memberCount: number
  attentionBadge?: string | null
  /** Opens the link modal; absent for who may not add a version. */
  onAdd?: () => void
  onShowSameTheme?: () => void
  onClose: () => void
}

/**
 * The versions panel's header in a phone's sheet: the whole title next to
 * the close button, then "Add a version" and Same theme as 44px buttons on
 * a row of their own, so nothing has to be cut short.
 */
export function SongVersionsSheetHeader({
  memberCount,
  attentionBadge,
  onAdd,
  onShowSameTheme,
  onClose,
}: SongVersionsSheetHeaderProps) {
  const { t } = useTranslation(['songs', 'common'])

  return (
    <div
      data-panel-header
      data-testid="versions-sheet-header"
      className="flex flex-shrink-0 flex-col border-b border-line"
    >
      <div className="flex min-h-12 items-center gap-2 py-0.5 pr-1 pl-3">
        <Layers className="h-5 w-5 shrink-0 text-fg-label" strokeWidth={1.5} />
        <h2
          data-testid="versions-title"
          className="min-w-0 flex-1 text-base font-medium text-fg"
        >
          {t('versions.title')}
          {memberCount > 0 ? (
            <span className="ml-1.5 text-sm font-normal text-fg-hint tabular-nums">
              ({memberCount})
            </span>
          ) : null}
          {attentionBadge ? (
            <span className="ml-1.5 text-sm text-fg-label">
              {attentionBadge}
            </span>
          ) : null}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common:buttons.close')}
          title={t('common:buttons.close')}
          data-testid="versions-close"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
        >
          <X className="h-5 w-5" strokeWidth={1.5} />
        </button>
      </div>
      {onAdd || onShowSameTheme ? (
        <div className="flex gap-2 px-3 pb-3">
          {onAdd ? (
            <Button
              variant="secondary"
              size="lg"
              onClick={onAdd}
              data-testid="versions-add"
              className="min-w-0 flex-1 px-3"
            >
              <Plus size={18} strokeWidth={1.75} className="shrink-0" />
              <span className="truncate">{t('versions.addButton')}</span>
            </Button>
          ) : null}
          {onShowSameTheme ? (
            <Button
              variant="secondary"
              size="lg"
              onClick={onShowSameTheme}
              title={t('sameTheme.title')}
              aria-label={t('sameTheme.title')}
              data-testid="versions-same-theme"
              className={onAdd ? 'w-11 shrink-0 px-0' : 'flex-1 px-3'}
            >
              <Compass size={18} strokeWidth={1.75} className="shrink-0" />
              {onAdd ? null : <span>{t('sameTheme.title')}</span>}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
