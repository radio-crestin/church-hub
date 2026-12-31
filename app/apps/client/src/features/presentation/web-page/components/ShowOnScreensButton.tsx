import { Loader2, MonitorUp } from 'lucide-react'
import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { useShowPage } from '../hooks/useShowPage'
import type { OpenWebPage } from '../types'
import { pressOnce } from '../utils/doublePress'

/** The large Show in the middle of a page just opened. */
export function ShowOnScreensButton({
  page,
  className,
  ref,
}: {
  page: OpenWebPage
  /** Its height, sides, corners and letters. */
  className: string
  ref: Ref<HTMLButtonElement>
}) {
  const { t } = useTranslation('presentation')
  const { show, isBusy } = useShowPage(page)
  return (
    <button
      ref={ref}
      type="button"
      data-testid="web-page-show"
      aria-disabled={isBusy}
      onKeyDown={pressOnce}
      onClick={() => !isBusy && show()}
      className={`flex shrink-0 items-center justify-center gap-2 bg-primary font-medium text-white transition-colors hover:bg-primary/90 aria-disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${className}`}
    >
      {isBusy ? (
        <Loader2 strokeWidth={1.5} className="size-[1.25em] animate-spin" />
      ) : (
        <MonitorUp strokeWidth={1.5} className="size-[1.25em]" />
      )}
      {t('webPage.show')}
    </button>
  )
}
