import { X } from 'lucide-react'
import { type MouseEvent, useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { AppMark } from '~/ui/brand/AppMark'
import { androidIntentUrl } from '../androidIntentUrl'

/** Its row (h-14) and bottom border, below the status bar. */
const BANNER_HEIGHT = 'calc(3.5rem + 1px)'

/** Pages keep the banner's height clear at their top (--top-inset, styles.css). */
function useBannerHeightKeptClear() {
  useEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--app-banner-height', BANNER_HEIGHT)
    return () => {
      root.removeProperty('--app-banner-height')
    }
  }, [])
}

const currentIntentUrl = () => androidIntentUrl(new URL(window.location.href))

/** The app's own pages move the address without a reload: the link follows it. */
const followCurrentPage = (event: MouseEvent<HTMLAnchorElement>) => {
  event.currentTarget.href = currentIntentUrl()
}

/**
 * "Open in the app" on an Android phone, at the top of the page, which
 * moves down below it (its own bottom bar stays clear): the store app on
 * this same page, or its Play Store page when it isn't installed.
 */
export function AndroidAppBanner({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useTranslation('publicApp')
  useBannerHeightKeptClear()
  return (
    <aside
      aria-label={t('appBanner.label')}
      data-testid="app-banner"
      className="fixed inset-x-0 top-0 z-40 border-b border-line bg-panel pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]"
    >
      <div className="flex h-14 items-center gap-2 pr-4 pl-1">
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('appBanner.dismiss')}
          data-testid="app-banner-dismiss"
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <X size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
        <AppMark size={32} />
        <div className="ml-1 min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-fg">
            {t('appName')}
          </p>
          <p className="truncate text-xs text-fg-hint">{t('appBanner.text')}</p>
        </div>
        <a
          href={currentIntentUrl()}
          onClick={followCurrentPage}
          data-testid="app-banner-open"
          className="relative flex h-9 shrink-0 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white transition-colors before:absolute before:-inset-1 hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          {t('appBanner.open')}
        </a>
      </div>
    </aside>
  )
}
