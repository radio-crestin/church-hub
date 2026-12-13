import { claimDemoSession } from './demoSession'
import type { Tour } from './tour'
import { DEMO_SESSION_PARAM } from '../../../client/src/features/demo/demoSession'

/**
 * The hero's real app. On a wide screen it is what the visitor meets: the
 * web app (/demo) in the window and what it projects (/demo/screen) on the
 * church's screen, loaded in the background once the page has settled and
 * the scene is near (not on Save-Data or 2G), the screenshot
 * of the view it opens on standing in until the app says it is ready.
 * "Watch the video tour" switches to the guided tour (src/client/tour.ts)
 * and "Try the app" back, the app kept as the visitor left it. Below 64rem,
 * or without the preload, the tour plays and "Try the app" loads the app on
 * request (below 64rem it opens the whole demo). Once it is ready, the
 * church's screen opens in a tab of its own, in step with the app (this
 * tab's demo session). The contract: docs/landing-demo.md. `data-mode`: app
 * or tour; `data-live`: loading (frames requested), booting (the app's page
 * is up), ready (it said so).
 */
const WIDE = '(width >= 64rem)'
const READY = 'church-hub-demo:ready'
/** The tour's step showing what the app opens on: the song, its first verse live. */
const OPENING_STEP = 2
const APP_SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-popups allow-modals'
const SCREEN_SANDBOX = 'allow-scripts allow-same-origin'

type Mode = 'app' | 'tour'

interface Connection {
  saveData?: boolean
  effectiveType?: string
}

/** Fifteen megabytes nobody asked for, unless the link is slow or metered. */
function mayPreload() {
  const { connection } = navigator as Navigator & { connection?: Connection }
  return !connection?.saveData && !/2g/.test(connection?.effectiveType ?? '')
}

/** Runs once the page has loaded, the browser is idle and `near` is close to the screen. */
function whenSettledAndNear(near: Element, run: () => void) {
  const watch = () => {
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        seen.disconnect()
        run()
      },
      { rootMargin: '50% 0px' },
    )
    seen.observe(near)
  }
  // Safari has no requestIdleCallback: a short wait stands in.
  const idle = () =>
    'requestIdleCallback' in window
      ? requestIdleCallback(watch, { timeout: 2000 })
      : setTimeout(watch, 500)
  if (document.readyState === 'complete') idle()
  else addEventListener('load', idle, { once: true })
}

/** A frame laid out at its own size (the app's layout needs a laptop's), scaled to fit its slot. */
function scaledFrame(
  slot: Element,
  frameAttributes: { src: string; title: string; sandbox: string },
  size: { width: number; height: number },
) {
  const holder = document.createElement('div')
  holder.className = 'demo-frame'
  const frame = document.createElement('iframe')
  frame.src = frameAttributes.src
  frame.title = frameAttributes.title
  frame.setAttribute('sandbox', frameAttributes.sandbox)
  frame.width = String(size.width)
  frame.height = String(size.height)
  // Until its page arrives a frame paints white: it shows from then on.
  frame.addEventListener(
    'load',
    () => holder.toggleAttribute('data-loaded', true),
    { once: true },
  )
  holder.append(frame)
  slot.append(holder)
  new ResizeObserver(() => {
    holder.style.setProperty(
      '--demo-scale',
      String(holder.clientWidth / size.width),
    )
  }).observe(holder)
  return frame
}

/** `url` as a page of this tab's demo session, when it has one. */
function inSession(url: string, session: string | null) {
  const page = new URL(url, location.href)
  if (session) page.searchParams.set(DEMO_SESSION_PARAM, session)
  return page.href
}

interface Parts {
  start: HTMLAnchorElement
  appScreen: Element
  screen: Element
  openScreen: HTMLAnchorElement
}

function connectDemo(scene: HTMLElement, tour: Tour, parts: Parts) {
  const { start, appScreen, screen, openScreen } = parts
  const wide = matchMedia(WIDE)

  /** The app and its screen, once: they stay while the tour plays. */
  async function load() {
    if (scene.dataset.live) return
    scene.dataset.live = 'loading'
    const session = await claimDemoSession()
    const app = scaledFrame(
      appScreen,
      {
        src: inSession(start.href, session),
        title: start.dataset.frameTitle ?? '',
        sandbox: APP_SANDBOX,
      },
      { width: 1440, height: 900 },
    )
    scaledFrame(
      screen,
      {
        src: '/demo/screen',
        title: start.dataset.screenTitle ?? '',
        sandbox: SCREEN_SANDBOX,
      },
      { width: 640, height: 360 },
    )
    app.addEventListener(
      'load',
      () => {
        if (scene.dataset.live === 'loading') scene.dataset.live = 'booting'
      },
      { once: true },
    )
    addEventListener('message', (event) => {
      if (event.source !== app.contentWindow) return
      if (event.origin !== location.origin || event.data?.type !== READY) return
      scene.dataset.live = 'ready'
    })
    // Where tabs can share the demo's server, its screen opens in one.
    if (session) {
      openScreen.href = inSession(openScreen.href, session)
      openScreen.hidden = false
    }
  }

  function setMode(mode: Mode) {
    scene.dataset.mode = mode
    if (mode === 'app') {
      tour.pause()
      tour.show(OPENING_STEP)
      void load()
    } else {
      tour.restart()
    }
  }

  function tryTheApp(event: Event) {
    if (!wide.matches) return
    event.preventDefault()
    setMode('app')
  }

  start.addEventListener('click', tryTheApp)
  scene.querySelector('[data-demo-try]')?.addEventListener('click', tryTheApp)
  scene
    .querySelector('[data-demo-watch]')
    ?.addEventListener('click', () => setMode('tour'))
  // Narrowed below 64rem: the window is too small to use the app in.
  wide.addEventListener('change', (query) => {
    if (!query.matches && scene.dataset.mode === 'app') setMode('tour')
  })

  if (wide.matches && mayPreload()) {
    scene.dataset.mode = 'app'
    tour.show(OPENING_STEP)
    whenSettledAndNear(scene, () => void load())
  }
}

export function setUpDemo(tour: Tour) {
  const scene = document.querySelector<HTMLElement>('[data-tour]')
  const start = scene?.querySelector<HTMLAnchorElement>('[data-demo-start]')
  const appScreen = scene?.querySelector('.app-screen')
  const screen = scene?.querySelector('.projection-screen .stage')
  const openScreen = scene?.querySelector<HTMLAnchorElement>(
    '[data-demo-open-screen]',
  )
  if (scene && start && appScreen && screen && openScreen) {
    connectDemo(scene, tour, { start, appScreen, screen, openScreen })
  }
}
