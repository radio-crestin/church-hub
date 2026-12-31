import { Loader2, MonitorUp } from 'lucide-react'
import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { useWebPageActions } from '../hooks/useWebPageActions'
import type { OpenWebPage } from '../types'

/** Puts the page on the screens; asked for while it loads, as soon as it can. */
export function ShowOnScreensButton({
  page,
  className,
  isHeld = false,
  ref,
}: {
  page: OpenWebPage
  /** Its height, sides, corners and letters. */
  className: string
  /** It takes no press for now. */
  isHeld?: boolean
  ref?: Ref<HTMLButtonElement>
}) {
  const { t } = useTranslation('presentation')
  const { act } = useWebPageActions()
  const isBusy = act.isPending || page.isWaiting
  return (
    <button
      ref={ref}
      type="button"
      data-testid="web-page-show"
      disabled={isBusy || isHeld || page.status === 'failed'}
      onClick={() => act.mutate({ id: page.id, action: 'show' })}
      className={`flex shrink-0 items-center justify-center gap-2 bg-primary font-medium text-white transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${isBusy || page.status === 'failed' ? 'opacity-50' : ''} ${className}`}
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
