import { AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useDataNotice } from '../hooks/useDataNotice'

/**
 * Says what happened to this computer's data at startup, until an
 * administrator dismisses it: an older Church Hub opened data a newer one
 * saved, and where the copy of that data is kept.
 */
export function DataNoticeBanner() {
  const { t } = useTranslation('common')
  const { notice, dismiss, isDismissing } = useDataNotice()
  if (!notice) return null

  const versions = { from: notice.fromVersion, to: notice.toVersion }
  return (
    <div
      data-testid="data-notice"
      role="alert"
      className="fixed inset-x-4 top-4 z-[60] mx-auto max-w-xl overflow-hidden rounded-xl border border-warning/40 bg-panel shadow-popover"
    >
      <div className="flex flex-col gap-3 bg-warning-tint p-4 text-fg sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <AlertTriangle
            strokeWidth={1.5}
            className="mt-0.5 h-4 w-4 shrink-0 text-warning"
          />
          <div className="min-w-0 text-sm break-words">
            <p className="font-semibold">{t('dataNotice.title')}</p>
            <p className="mt-1">{t('dataNotice.opened', versions)}</p>
            <p className="mt-1">
              {notice.keptIn
                ? t('dataNotice.kept', { file: notice.keptIn })
                : t('dataNotice.notKept')}{' '}
              {t('dataNotice.getBack', versions)}
            </p>
          </div>
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="self-end sm:self-start"
          onClick={dismiss}
          disabled={isDismissing}
          data-testid="data-notice-dismiss"
        >
          {t('dataNotice.dismiss')}
        </Button>
      </div>
    </div>
  )
}
