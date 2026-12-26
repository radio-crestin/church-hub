import { Download, Loader2, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { formatRelativeTime } from '~/features/sync/utils/formatRelativeTime'
import { BackButton, Button } from '~/ui/button'
import { PHONE_BAR_LABEL, PHONE_BAR_WORD } from '~/ui/layout/phone-bar-label'
import { PageHeader } from '~/ui/page'

interface DiscoveryHeaderProps {
  onBack?: () => void
  selectedCount: number
  totalCount: number
  /** The selection updates library songs too, not only adds new ones. */
  includesUpdates: boolean
  onImport: () => void
  isImporting: boolean
  isChecking: boolean
  /** When the sources were last checked for new songs. */
  checkedAt: number | null
  onCheckAgain: () => void
}

/** The page's header: back, title, then "import" or "apply" (primary) and "check again". */
export function DiscoveryHeader({
  onBack,
  selectedCount,
  totalCount,
  includesUpdates,
  onImport,
  isImporting,
  isChecking,
  checkedAt,
  onCheckAgain,
}: DiscoveryHeaderProps) {
  const { t, i18n } = useTranslation('songDiscovery')
  const { t: tSidebar } = useTranslation('sidebar')

  const checkState = isChecking
    ? t('source.checkingAll')
    : checkedAt &&
      t('source.lastChecked', {
        when: formatRelativeTime(checkedAt, i18n.language),
      })

  const importLabel = includesUpdates
    ? t('toolbar.applySelected', { count: selectedCount })
    : selectedCount === totalCount
      ? t('toolbar.importAll', { count: selectedCount })
      : t('toolbar.importSelected', { count: selectedCount })

  return (
    <PageHeader
      back={
        onBack && (
          <BackButton
            destination={tSidebar('navigation.songs')}
            onClick={onBack}
            testId="discovery-back"
          />
        )
      }
      title={t('page.title')}
      meta={
        checkState && (
          <span
            data-testid="discovery-check-state"
            className="truncate text-sm text-fg-hint max-md:text-xs"
          >
            {checkState}
          </span>
        )
      }
      actions={
        <>
          <Button
            variant="primary"
            onClick={onImport}
            disabled={selectedCount === 0 || isImporting}
            className="gap-2"
          >
            {isImporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span className={PHONE_BAR_LABEL}>{importLabel}</span>
            <span aria-hidden className={`md:hidden ${PHONE_BAR_WORD}`}>
              {t(includesUpdates ? 'toolbar.apply' : 'toolbar.import')}
            </span>
          </Button>
          <Button
            variant="secondary"
            onClick={onCheckAgain}
            disabled={isChecking}
            aria-label={t('source.checkAll')}
            className="gap-2"
          >
            <RefreshCw
              className={`h-4 w-4 ${isChecking ? 'animate-spin' : ''}`}
            />
            <span className={PHONE_BAR_LABEL}>{t('source.checkAll')}</span>
          </Button>
        </>
      }
    />
  )
}
