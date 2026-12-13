import { ExternalLink } from 'lucide-react'
import type { MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { APP_LINK_HOST } from '~/features/app-banner/storeIds'
import { openExternalUrl } from '~/features/livestream/utils/openInBrowser'

/** The landing page, which the store app leaves to the browser (NOT_APP_PATHS). */
const DOWNLOAD_URL = `https://${APP_LINK_HOST}/`

/**
 * Under "Connect to your church computer": the phone controls Church Hub on
 * the church computer, so it's installed there first, from the hub's
 * address, shown in full to type on the computer. The link opens in the
 * phone's browser, not in the app. It stays grey, not the primary blue of
 * links, so the Connect button stays the one blue thing on the screen.
 */
export function InstallOnComputerNote() {
  const { t } = useTranslation('settings')

  const openDownloadPage = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    void openExternalUrl(DOWNLOAD_URL)
  }

  return (
    <div data-testid="phone-start-install" className="pt-3 text-center">
      <p className="text-balance text-xs text-fg-hint">
        {t('sections.apiUrl.start.install.note')}
      </p>
      <a
        href={DOWNLOAD_URL}
        onClick={openDownloadPage}
        data-testid="phone-start-install-link"
        className="mx-auto flex min-h-11 w-fit items-center gap-1.5 rounded text-sm font-medium text-fg underline decoration-line-strong underline-offset-2 hover:decoration-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
      >
        {APP_LINK_HOST}
        <ExternalLink
          aria-hidden="true"
          strokeWidth={1.75}
          className="h-3.5 w-3.5 text-fg-label"
        />
      </a>
    </div>
  )
}
