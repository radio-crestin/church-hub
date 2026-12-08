import React from 'react'
import ReactDOM from 'react-dom/client'

import './styles.css'

import { isDemoPage, isDemoScreenPage } from './features/demo'
import {
  addingChurch,
  ChurchPage,
  churchAskedFor,
  LOGIN_PATH,
  LoginPage,
  openChurchPage,
  openSharedSong,
  readSignInReturn,
  SharedSongPage,
  startWebApp,
  WebAppNoticePage,
} from './features/public-app'
import { FirstPaintMarks } from './features/public-app/components/FirstPaintMarks'
import { initPublicI18n } from './features/public-app/i18n'
import { registerServiceWorkerWhenIdle } from './features/public-app/service/registerServiceWorkerWhenIdle'
import { followSystemTheme } from './features/public-app/utils/followSystemTheme'
import { parseWatchUrl } from './features/shared-screens/viewer/parseWatchUrl'
import { hideLoadingScreen } from './features/startup/loadingScreen'

/**
 * Entry of the web app (`bun run build:public`), for any phone or browser:
 * the full app, on the church PC or on the church's server running in this
 * browser, or as a guest (startWebApp). Its service worker, installed once
 * the page shows, keeps it working offline and updates it in the
 * background. A song's link opens its public page (or the song, on a
 * device of its church); a shared screen's
 * link, that screen live; a church's address (`/<slug>`) opens the
 * church's page, and `/login` the sign-in of a church's users. `/demo` is
 * the landing page's embedded app, apart from all of that (features/demo).
 */
// The demo installs nothing: it is a page inside another.
if (!isDemoPage()) void registerServiceWorkerWhenIdle()

/** Shows a page of the web app's own: no church server behind it. */
async function renderPage(page: React.ReactNode) {
  followSystemTheme()
  await initPublicI18n()
  hideLoadingScreen()
  const root = document.getElementById('app')
  if (!root) return
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <FirstPaintMarks />
      {page}
    </React.StrictMode>,
  )
}

/** The landing page's embedded app, or what it projects. */
async function startDemoPage(): Promise<void> {
  if (isDemoScreenPage()) {
    const { startDemoScreen } = await import(
      './features/demo/service/startDemoScreen'
    )
    return startDemoScreen()
  }
  const { startDemo } = await import('./features/demo/service/startDemo')
  return startDemo()
}

void (async () => {
  if (isDemoPage()) return startDemoPage()
  // A shared screen's link (T-3028): that screen live, nothing else.
  const watch = parseWatchUrl(new URL(window.location.href))
  if (watch) {
    const { SharedScreenViewer } = await import(
      './features/shared-screens/viewer/SharedScreenViewer'
    )
    return renderPage(<SharedScreenViewer target={watch} />)
  }
  // The web sign-in: Google, then the churches this account is a user of.
  if (window.location.pathname === LOGIN_PATH) {
    return renderPage(
      <LoginPage
        signIn={readSignInReturn()}
        church={churchAskedFor()}
        adding={addingChurch()}
      />,
    )
  }
  // A song's link: its page, straight from the shared copy.
  const shared = await openSharedSong()
  if (shared) {
    return renderPage(
      <SharedSongPage result={shared.result} onOpenInApp={shared.openInApp} />,
    )
  }
  const church = await openChurchPage()
  if (church) return renderPage(<ChurchPage result={church} />)
  const notice = await startWebApp()
  if (notice) await renderPage(<WebAppNoticePage notice={notice} />)
})()
