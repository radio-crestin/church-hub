import { isDemoScreenPage } from '../demoPaths'

/**
 * The demo's messages (docs/landing-demo.md). To the page embedding it:
 * DEMO_READY once its app starts. To the other frames of that page:
 * DEMO_STARTED when a demo's server starts, so a screen frame still on an
 * older one (the demo was reset) connects again.
 */
export const DEMO_READY = 'church-hub-demo:ready'
export const DEMO_STARTED = 'church-hub-demo:started'

function otherFrames(): Window[] {
  const parent = window.parent
  if (parent === window) return []
  return Array.from(
    { length: parent.frames.length },
    (_, i) => parent.frames[i],
  ).filter((frame): frame is Window => Boolean(frame) && frame !== window)
}

export function announceDemoStarted(): void {
  for (const frame of otherFrames()) {
    frame.postMessage({ type: DEMO_STARTED }, window.location.origin)
  }
}

/** Framed in a landing page, which shows the demo once it says it is ready. */
export function isFramedDemo(): boolean {
  return window.parent !== window
}

export function announceDemoReady(): void {
  if (!isFramedDemo()) return
  window.parent.postMessage({ type: DEMO_READY }, window.location.origin)
}

/** A screen frame reloads (and connects again) when a demo starts anew. */
export function reloadWhenDemoRestarts(): void {
  window.addEventListener('message', (event) => {
    if (
      event.origin === window.location.origin &&
      event.data?.type === DEMO_STARTED &&
      isDemoScreenPage()
    ) {
      window.location.reload()
    }
  })
}

/** The windows the demo's server may run in: this one's opener, its siblings. */
export function demoServerHosts(): Window[] {
  const opener = window.opener as Window | null
  return opener && opener !== window
    ? [opener, ...otherFrames()]
    : otherFrames()
}
