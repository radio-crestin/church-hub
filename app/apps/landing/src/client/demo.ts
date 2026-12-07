/**
 * "Try it yourself": on a wide screen the hero's laptop becomes the real web
 * app (/demo) and the church's screen what it projects (/demo/screen), both
 * framed, loaded only when the visitor asks (about 15 MB). Below 64rem the
 * link opens the whole demo instead. The contract: docs/landing-demo.md.
 * `data-live` on the scene: loading (frames requested), booting (the app's
 * own start screen shows), ready (the app said so).
 */
const WIDE = '(width >= 64rem)'
const READY = 'church-hub-demo:ready'
const APP_SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-popups allow-modals'
const SCREEN_SANDBOX = 'allow-scripts allow-same-origin'
/** The tour's controls: any of them takes the visitor back to the tour. */
const TOUR_CONTROLS =
  '[data-tour-play], [data-tour-previous], [data-tour-next], [data-tour-restart], [data-tour-goto]'

type Live = 'loading' | 'booting' | 'ready'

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
  holder.append(frame)
  slot.append(holder)
  const resize = new ResizeObserver(() => {
    holder.style.setProperty(
      '--demo-scale',
      String(holder.clientWidth / size.width),
    )
  })
  resize.observe(holder)
  return {
    frame,
    remove() {
      resize.disconnect()
      holder.remove()
    },
  }
}

function connectDemo(
  scene: HTMLElement,
  start: HTMLAnchorElement,
  laptop: Element,
  screen: Element,
) {
  const label = start.querySelector('[data-demo-label]')
  let frames: ReturnType<typeof scaledFrame>[] = []
  let listening = new AbortController()

  function setLive(live: Live | null) {
    if (live) scene.dataset.live = live
    else delete scene.dataset.live
    if (label) {
      label.textContent =
        (live ? start.dataset.labelBack : start.dataset.labelStart) ?? ''
    }
  }

  function enter() {
    // The tour holds still while the visitor plays (src/client/tour.ts).
    scene.dispatchEvent(new Event('tour:hold'))
    setLive('loading')
    const app = scaledFrame(
      laptop,
      {
        src: start.href,
        title: start.dataset.frameTitle ?? '',
        sandbox: APP_SANDBOX,
      },
      { width: 1440, height: 900 },
    )
    const projection = scaledFrame(
      screen,
      {
        src: '/demo/screen',
        title: start.dataset.screenTitle ?? '',
        sandbox: SCREEN_SANDBOX,
      },
      { width: 640, height: 360 },
    )
    frames = [app, projection]
    listening = new AbortController()
    const { signal } = listening
    app.frame.addEventListener(
      'load',
      () => {
        if (scene.dataset.live === 'loading') setLive('booting')
      },
      { signal },
    )
    window.addEventListener(
      'message',
      (event) => {
        if (event.source !== app.frame.contentWindow) return
        if (event.origin !== location.origin || event.data?.type !== READY)
          return
        setLive('ready')
      },
      { signal },
    )
  }

  function leave() {
    listening.abort()
    for (const frame of frames) frame.remove()
    frames = []
    setLive(null)
  }

  start.addEventListener('click', (event) => {
    if (!matchMedia(WIDE).matches) return
    event.preventDefault()
    if (scene.dataset.live) leave()
    else enter()
  })
  for (const control of scene.querySelectorAll(TOUR_CONTROLS)) {
    control.addEventListener('click', () => {
      if (scene.dataset.live) leave()
    })
  }
  // Narrowed below 64rem with the demo open: the laptop is too small for it.
  matchMedia(WIDE).addEventListener('change', (query) => {
    if (!query.matches && scene.dataset.live) leave()
  })
}

export function setUpDemo() {
  const scene = document.querySelector<HTMLElement>('[data-tour]')
  const start = scene?.querySelector<HTMLAnchorElement>('[data-demo-start]')
  const laptop = scene?.querySelector('.laptop-screen')
  const screen = scene?.querySelector('.projection-screen .stage')
  if (scene && start && laptop && screen) {
    connectDemo(scene, start, laptop, screen)
  }
}
