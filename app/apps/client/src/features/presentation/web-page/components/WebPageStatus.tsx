import { AlertTriangle, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useWebPageActions } from '../hooks/useWebPageActions'
import type { OpenWebPage } from '../types'

/**
 * In the picture's place while there is none: the page is loading (and goes on
 * the screens after, when that was asked), or can't be shown, and why.
 */
export function WebPageStatus({ page }: { page: OpenWebPage }) {
  const { t } = useTranslation('presentation')
  const { open, openQuick } = useWebPageActions()
  if (page.status === 'ready') return null
  const { itemId, scheduleId, url, title, isQuick } = page
  const again = { address: url, title, itemId, scheduleId }
  return (
    <div
      role="status"
      data-testid="web-page-status"
      className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-[inherit] bg-field p-6 text-center text-sm text-fg-body"
    >
      {page.error ? (
        <>
          <AlertTriangle
            size={24}
            strokeWidth={1.5}
            className="text-warning"
            aria-hidden
          />
          <p className="max-w-md">{t(`webPage.errors.${page.error}`)}</p>
          <button
            type="button"
            disabled={open.isPending || openQuick.isPending}
            onClick={() => (isQuick ? openQuick.mutate() : open.mutate(again))}
            className="h-9 rounded-lg bg-raised px-4 font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-hover disabled:opacity-50"
          >
            {t('webPage.tryAgain')}
          </button>
        </>
      ) : (
        <>
          <Loader2 size={24} strokeWidth={1.5} className="animate-spin" />
          <p>{page.isWaiting ? t('webPage.waiting') : t('webPage.loading')}</p>
        </>
      )}
    </div>
  )
}
