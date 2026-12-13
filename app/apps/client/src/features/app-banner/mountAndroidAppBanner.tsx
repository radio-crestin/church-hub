import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'

import { createPublicI18n } from '~/features/public-app/i18n'
import { dismissAppBanner } from './appBannerDismissal'
import { releaseBannerSpace } from './bannerSpace'
import { AndroidAppBanner } from './components/AndroidAppBanner'

/**
 * Draws the Android "Open in the app" banner in a root of its own, beside
 * whichever page shows (the app, a song's or a church's page), in the space
 * kept for it (reserveBannerSpace), until it is closed.
 */
export async function mountAndroidAppBanner(): Promise<void> {
  const i18n = await createPublicI18n()
  const host = document.createElement('div')
  // First in the page, as it shows: read and tabbed to before the page.
  document.body.prepend(host)
  const root = createRoot(host)
  const dismiss = () => {
    dismissAppBanner()
    root.unmount()
    host.remove()
    releaseBannerSpace()
  }
  root.render(
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <AndroidAppBanner onDismiss={dismiss} />
      </I18nextProvider>
    </StrictMode>,
  )
}
