import { Loader2, MonitorUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useWebPageActions } from '../hooks/useWebPageActions'
import type { OpenWebPage } from '../types'

/** Puts the page on the screens; asked for while it loads, as soon as it can. */
export function ShowOnScreensButton({
  page,
  className = 'h-8 px-3',
}: {
  page: OpenWebPage
  className?: string
}) {
  const { t } = useTranslation('presentation')
  const { act } = useWebPageActions()
  const isBusy = act.isPending || page.isWaiting
  return (
    <button
      type="button"
      data-testid="web-page-show"
      disabled={isBusy || page.status === 'failed'}
      onClick={() => act.mutate({ id: page.id, action: 'show' })}
      className={`flex shrink-0 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${className}`}
    >
      {isBusy ? (
        <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
      ) : (
        <MonitorUp size={16} strokeWidth={1.5} />
      )}
      {t('webPage.show')}
    </button>
  )
}
