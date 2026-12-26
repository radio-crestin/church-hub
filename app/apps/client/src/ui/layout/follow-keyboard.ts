import {
  expectedKeyboardHeight,
  rememberKeyboardHeight,
} from './expected-keyboard-height'
import { followTaps } from './follow-taps'
import { raisesKeyboard } from './raises-keyboard'

/** Above this zoom the visual viewport is smaller because of a pinch, not a keyboard. */
const ZOOMED_IN = 1.01
/** Less than this is a scrollbar or a toolbar settling, not a keyboard. */
const SMALLEST_KEYBOARD_PX = 80
/** A window this much shorter while typing lost its room to a keyboard, not to a browser's toolbar. */
const SMALLEST_RESIZE_PX = 150
/**
 * How long a tap on a field waits for its keyboard: with a real one attached
 * none comes. The first one after a phone starts can take over a second, and
 * the bars must not flash back before it.
 */
const KEYBOARD_WAIT_MS = 3000
/** A scroll with no event for this long has ended (iOS has no `scrollend` before 26.2). */
const SCROLL_REST_MS = 100

/**
 * Follows a phone's on-screen keyboard. Every phone tells of it in its own way:
 * - Safari and Chrome only shrink the visual viewport (never `dvh`);
 * - the iPhone app shrinks `innerHeight` with it, so the two are never compared:
 *   what is covered is measured against `100dvh`, the height of `.app-shell`;
 * - the Android app ends above the keyboard (tauri-plugin-keyboard-inset), as
 *   does a browser that resizes its page: the whole window gets shorter.
 *
 * While it shows, `--keyboard-height` is what it covers of the page, so the
 * app's window (`.app-shell`) ends above it and a focused field scrolls into
 * the room left; `--bottom-inset` is 0, as it covers the home indicator too.
 *
 * `data-keyboard-open` hides the phone's bottom bars for the field being
 * typed in: from the tap on the field, before the keyboard slides up, so they
 * never ride on it, until the keyboard is gone. The room for the keyboard is
 * made at the tap too, so the field is already where it will be. When none
 * comes they are back, but never under a finger: a button beside the field
 * stays where it is until its tap is done.
 *
 * Returns the function that stops it.
 */
export function followKeyboard(): () => void {
  const viewport = window.visualViewport
  if (!viewport) return () => {}
  const root = document.documentElement
  const touch = window.matchMedia('(pointer: coarse)')

  // As tall as the app's window without a keyboard: 100dvh, in px.
  const ruler = document.createElement('div')
  ruler.style.cssText =
    'position:fixed;top:0;width:0;height:100dvh;visibility:hidden;pointer-events:none'
  document.body.append(ruler)

  let fullHeight = 0
  let fullWidth = 0
  let isOpen = false
  let wait: number | undefined
  /** No keyboard after all, learnt in the middle of a tap. */
  let isGivenUp = false
  let scrolled: number | undefined
  /** What the finger touched last. */
  let touched: Node | null = null
  /** The last tap on a field brought no keyboard: a real one is attached. */
  let hasRealKeyboard = false

  const cover = (height: number) => {
    if (height > 0) root.style.setProperty('--keyboard-height', `${height}px`)
    else root.style.removeProperty('--keyboard-height')
  }

  const mark = () => {
    if (isOpen || wait !== undefined) root.dataset.keyboardOpen = ''
    else delete root.dataset.keyboardOpen
  }

  const stopWaiting = () => {
    window.clearTimeout(wait)
    wait = undefined
    isGivenUp = false
  }

  // iOS scrolls the page to show the field; the app now ends above the
  // keyboard, so its own area scrolls the field into view instead.
  const unscroll = () => {
    if (isOpen && window.scrollY !== 0) window.scrollTo(0, 0)
  }

  // Its scroll may still be sliding after the keyboard is up: undone once it ends.
  const onScroll = () => {
    window.clearTimeout(scrolled)
    scrolled = window.setTimeout(unscroll, SCROLL_REST_MS)
  }

  // A field with more lines than there is room for marks the one typed on.
  const showField = () => {
    const field = document.activeElement
    const line = field?.parentElement?.querySelector('[data-caret]')
    ;(line ?? field)?.scrollIntoView({ block: 'nearest' })
  }

  const update = () => {
    const height = ruler.offsetHeight
    if (window.innerWidth !== fullWidth || height > fullHeight) {
      fullWidth = window.innerWidth
      fullHeight = height
    }
    const isZoomed = viewport.scale > ZOOMED_IN
    const covered = isZoomed ? 0 : Math.round(height - viewport.height)
    const covers = covered >= SMALLEST_KEYBOARD_PX
    isOpen =
      covers ||
      (!isZoomed &&
        touch.matches &&
        fullHeight - height >= SMALLEST_RESIZE_PX &&
        raisesKeyboard(document.activeElement))

    cover(covers ? covered : 0)
    if (covers) rememberKeyboardHeight(covered)
    if (isOpen) {
      hasRealKeyboard = false
      root.style.setProperty('--bottom-inset', '0px')
      stopWaiting()
      unscroll()
      requestAnimationFrame(showField)
    } else {
      root.style.removeProperty('--bottom-inset')
    }
    mark()
  }

  const onTouch = (event: Event) => {
    touched = event.target as Node
  }

  // iOS slides the page to put a tapped field in the middle, in view or not,
  // by where the field is right now, once it has the focus. Above the page
  // until the next frame, too short to see, it leaves nothing to slide to.
  const onFocus = (event: Event) => {
    const field = event.target
    if (!touch.matches || !(field instanceof HTMLElement)) return
    if (!raisesKeyboard(field) || !field.contains(touched)) return
    field.style.translate = '0 -100vh'
    requestAnimationFrame(() => field.style.removeProperty('translate'))
  }

  // A tap on a field: its first one, which moves the focus there (iOS looks
  // where the field is right after), or one that brings the keyboard back.
  const onTap = () => {
    const field = document.activeElement
    if (isOpen || !touch.matches || !raisesKeyboard(field)) return
    if (hasRealKeyboard || !field?.contains(touched)) return
    stopWaiting()
    wait = window.setTimeout(() => {
      hasRealKeyboard = true
      giveUp()
    }, KEYBOARD_WAIT_MS)
    cover(expectedKeyboardHeight(ruler.offsetHeight))
    mark()
  }

  // No keyboard after all.
  const giveUp = () => {
    if (wait === undefined) return
    if (taps.isTapping()) {
      isGivenUp = true
      return
    }
    stopWaiting()
    cover(0)
    mark()
  }

  const taps = followTaps(() => {
    if (isGivenUp) giveUp()
  })

  update()
  viewport.addEventListener('resize', update)
  window.addEventListener('scroll', onScroll)
  document.addEventListener('pointerdown', onTouch, true)
  document.addEventListener('focusin', onFocus)
  document.addEventListener('focusin', onTap)
  document.addEventListener('click', onTap)
  document.addEventListener('focusout', giveUp)
  return () => {
    viewport.removeEventListener('resize', update)
    window.removeEventListener('scroll', onScroll)
    window.clearTimeout(scrolled)
    document.removeEventListener('pointerdown', onTouch, true)
    document.removeEventListener('focusin', onFocus)
    document.removeEventListener('focusin', onTap)
    document.removeEventListener('click', onTap)
    document.removeEventListener('focusout', giveUp)
    taps.stop()
    stopWaiting()
    ruler.remove()
    root.style.removeProperty('--keyboard-height')
    root.style.removeProperty('--bottom-inset')
    delete root.dataset.keyboardOpen
  }
}
