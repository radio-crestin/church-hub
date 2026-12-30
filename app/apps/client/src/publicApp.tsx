import React from 'react'
import ReactDOM from 'react-dom/client'

import './styles.css'

import { offerStoreApp } from './features/app-banner/offerStoreApp'
import { captureInstallPrompt } from './features/app-install/service/captureInstallPrompt'
import { parseGuestChatUrl } from './features/chat/guest/service/chatLinkUrl'
import { takeChatKeysOfPage } from './features/chat-keys/service/takeChatKeysOfPage'
import {
  isEmbedPage,
  type VideoPageAddress,
  videoPageAddress,
} from './features/church-videos/service/videoPageAddress'
import { isDemoPage, isDemoScreenPage } from './features/demo/demoPaths'
import { FirstPaintMarks } from './features/public-app/components/FirstPaintMarks'
import { initPublicI18n } from './features/public-app/i18n'
import { appPathAsked } from './features/public-app/service/churchAddress'
import {
  bindingOfSlug,
  getChurchBinding,
} from './features/public-app/service/churchBinding'
import { takeSignInParam } from './features/public-app/service/churchMenuRequest'
import {
  churchSlugOfPath,
  type PublicChurch,
} from './features/public-app/service/churchPage'
import { openChurchPage } from './features/public-app/service/openChurchPage'
import { openSharedSong } from './features/public-app/service/openSharedSong'
import {
  computerBase,
  isComputerPage,
  isPairPage,
  listPairedComputers,
} from './features/public-app/service/pairedComputer'
import { registerServiceWorkerWhenIdle } from './features/public-app/service/registerServiceWorkerWhenIdle'
import { sharedSongLink } from './features/public-app/service/sharedSong'
import {
  ACCOUNT_PATH,
  SIGN_IN_RETURN_PATH,
} from './features/public-app/service/signInPaths'
import { followSystemTheme } from './features/public-app/utils/followSystemTheme'
import { isShortLink } from './features/public-app/utils/isShortLink'
import { parseWatchUrl } from './features/shared-screens/viewer/parseWatchUrl'
import { hideLoadingScreen } from './features/startup/loadingScreen'
import { installTooltips } from './ui/tooltip'

/**
 * Entry of the web app (`bun run build:public`), for any phone or browser:
 * the full app, on the church PC or on the church's server running in this
 * browser, or as a guest (startWebApp). Its service worker, installed once
 * the page shows, keeps it working offline and updates it in the
 * background. A song's link opens its public page (or the song, on a
 * device of its church); a shared screen's
 * link, that screen live; a livestream's address (`/live/<id>`), its
 * video; a church's address (`/<slug>`) opens the
 * church's page. Signing in and choosing a church happen in the app's
 * church menu; `?signin` signs in (Google, when signed out) and opens it;
 * `/login`, where Google sends the sign-in back, draws nothing and goes on
 * to the app (finishSignIn).
 * `/demo` is the landing page's embedded app, apart from all of that
 * (features/demo).
 *
 * This file only picks the page from the address (and the churches this
 * browser keeps): each page's code loads when it is the one shown, beside
 * its data, so a song's link downloads that page alone, not the app.
 * docs/web-app-boot-measurements.md measures it.
 */
// The chat keys an invite brought, out of the address before anything reads
// or logs it.
takeChatKeysOfPage()

const BASE = import.meta.env.BASE_URL

// The demo and an embedded video install nothing: each is a page inside
// another.
if (!isDemoPage() && !isEmbedPage()) {
  void registerServiceWorkerWhenIdle()
  // The browser's offer to install, for the sidebar's Install dialog.
  captureInstallPrompt()
}
// On a phone, the store app (not on the demo, a page of the landing's).
offerStoreApp()

/** Shows a page of the web app's own: no church server behind it. */
async function renderPage(page: React.ReactNode, addTexts?: () => void) {
  followSystemTheme()
  await initPublicI18n()
  addTexts?.()
  hideLoadingScreen()
  const root = document.getElementById('app')
  if (!root) return
  installTooltips()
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

/** Google's answer (or an old link): the church it opens, else the app with its church menu. */
async function finishSignIn(): Promise<void> {
  const flow = await import('./features/public-app/service/finishSignIn')
  if (await flow.finishSignIn()) return
  return startApp()
}

/** The account page: signing in, then the account and deleting it. */
async function showAccountPage(): Promise<void> {
  const { AccountPage } = await import(
    './features/public-app/components/account/AccountPage'
  )
  return renderPage(<AccountPage />)
}

/** A song's link: its page, straight from the shared copy. */
async function showSharedSong(): Promise<void> {
  const [shared, { SharedSongPage }] = await Promise.all([
    openSharedSong(),
    import('./features/public-app/components/SharedSongPage'),
  ])
  if (!shared) return
  return renderPage(
    <SharedSongPage result={shared.result} onOpenInApp={shared.openInApp} />,
  )
}

const loadChurchPage = () =>
  import('./features/public-app/components/ChurchPage')

/**
 * A page of a church this browser doesn't keep, from its address (a link
 * someone shared): its user gets the page, anyone signed out the app
 * asking to sign in (false: the app starts), anyone else no access.
 */
async function openSharedChurch(
  church: PublicChurch,
  rest: string,
): Promise<boolean> {
  const { openSharedAddress } = await import(
    './features/public-app/service/openSharedAddress'
  )
  const outcome = await openSharedAddress(church, rest)
  if (outcome.kind === 'signIn') return false
  if (outcome.kind === 'opening') return true
  // The address it was asked at: a reload asks again.
  window.history.replaceState(null, '', `${BASE}${church.slug}${rest}`)
  const { NoAccessPage } = await import(
    './features/public-app/components/NoAccessPage'
  )
  await renderPage(
    <NoAccessPage church={church} email={outcome.email} rest={rest} />,
  )
  return true
}

/**
 * A church's page, when the address is one (null: the app opens). Its code
 * loads beside the church, but on a browser keeping that church, where
 * most of its addresses open the app. An app page of a church it doesn't
 * keep goes by the account (openSharedChurch): the address picks the
 * church.
 */
async function showChurchPage(slug: string): Promise<boolean> {
  const code = bindingOfSlug(slug) ? null : loadChurchPage()
  // Read before openChurchPage moves the address to the church's page.
  const asked = appPathAsked(slug)
  const church = await openChurchPage()
  if (!church) return false
  if (asked && church.kind === 'found') {
    return openSharedChurch(church.church, asked)
  }
  const { ChurchPage } = await (code ?? loadChurchPage())
  await renderPage(<ChurchPage result={church} />)
  return true
}

/** The app (startWebApp), or what keeps it from starting. */
async function startApp(): Promise<void> {
  const asked = takeSignInParam()
  if (asked) {
    const flow = await import('./features/public-app/service/finishSignIn')
    if (await flow.signInAsked(asked === 'add')) return
  }
  const { startWebApp } = await import(
    './features/public-app/service/startWebApp'
  )
  const notice = await startWebApp()
  if (!notice) return
  const { WebAppNoticePage } = await import(
    './features/public-app/components/WebAppNoticePage'
  )
  return renderPage(<WebAppNoticePage notice={notice} />)
}

/** A livestream's video, its embed, or all of a church's by its secret link. */
async function showVideoPage(address: VideoPageAddress): Promise<void> {
  const { addVideoTexts, videoPage } = await import(
    './features/church-videos/public/openVideoPage'
  )
  return renderPage(videoPage(address), addVideoTexts)
}

/** A church computer's code (`/pair`), or one this browser was paired with. */
async function showPairedComputer(): Promise<void> {
  const { startPairedComputer } = await import(
    './features/public-app/service/startPairedComputer'
  )
  return startPairedComputer()
}

/**
 * The hub's first page (an app on the home screen opens it) with no church
 * joined here, but a church computer this browser was paired with: its
 * address. Asked before any more code loads: with no internet, only what
 * the computer's own pages used is kept.
 */
function computerAtFirstPage(): string | null {
  const { pathname, search, hash } = window.location
  if (pathname !== BASE || search || hash || getChurchBinding()) return null
  const [computer] = listPairedComputers()
  return computer ? computerBase(computer.id) : null
}

void (async () => {
  if (isDemoPage()) return startDemoPage()
  if (isPairPage() || isComputerPage()) return showPairedComputer()
  const computer = computerAtFirstPage()
  if (computer) return window.location.replace(computer)
  const video = videoPageAddress(new URL(window.location.href))
  if (video) return showVideoPage(video)
  // A shared screen's link (T-3028): that screen live, nothing else.
  const watch = parseWatchUrl(new URL(window.location.href))
  if (watch) {
    const { SharedScreenViewer } = await import(
      './features/shared-screens/viewer/SharedScreenViewer'
    )
    return renderPage(<SharedScreenViewer target={watch} />)
  }
  // A chat room's secret link: that room, as a guest, nothing else.
  const guestChat = parseGuestChatUrl(new URL(window.location.href))
  if (guestChat) {
    const { startGuestChat } = await import(
      './features/chat/guest/service/startGuestChat'
    )
    return startGuestChat(guestChat)
  }
  // A short join or screen link, under the church's address: the app's.
  if (isShortLink(new URL(window.location.href))) return startApp()
  if (window.location.pathname === SIGN_IN_RETURN_PATH) return finishSignIn()
  if (window.location.pathname === ACCOUNT_PATH) return showAccountPage()
  if (sharedSongLink()) return showSharedSong()
  const slug = churchSlugOfPath()
  if (slug && (await showChurchPage(slug))) return
  return startApp()
})()
