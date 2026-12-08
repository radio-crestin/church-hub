/**
 * The Fullscreen API with Safari's prefixed one (iPads before Safari 16.4).
 * An iPhone has neither for a page's elements, only for a <video>, and the
 * viewer draws on canvases: there it is not offered.
 */
interface PrefixedDocument extends Document {
  webkitFullscreenEnabled?: boolean
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => Promise<void> | void
}

interface PrefixedElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void
}

const doc = () => document as PrefixedDocument

export const canFullscreen = () =>
  !!(doc().fullscreenEnabled || doc().webkitFullscreenEnabled)

export const fullscreenElement = () =>
  doc().fullscreenElement ?? doc().webkitFullscreenElement ?? null

/** The events that say full screen began or ended. */
export const FULLSCREEN_EVENTS = ['fullscreenchange', 'webkitfullscreenchange']

export async function enterFullscreen(element: HTMLElement) {
  const target = element as PrefixedElement
  if (target.requestFullscreen) await target.requestFullscreen()
  else await target.webkitRequestFullscreen?.()
}

export async function exitFullscreen() {
  if (document.exitFullscreen) await document.exitFullscreen()
  else await doc().webkitExitFullscreen?.()
}
