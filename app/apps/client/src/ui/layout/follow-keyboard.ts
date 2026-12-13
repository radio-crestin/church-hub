/** Above this zoom the visual viewport is smaller because of a pinch, not a keyboard. */
const ZOOMED_IN = 1.01
/** Less than this is a scrollbar or a toolbar settling, not a keyboard. */
const SMALLEST_KEYBOARD_PX = 80

/**
 * Keeps `--keyboard-height` on the page at the height the on-screen
 * keyboard covers, so the app's window (`.app-shell`) ends above it and a
 * focused field scrolls into the room left: iOS and Android Chrome only
 * shrink the visual viewport for it, never `dvh`. While it shows it also
 * covers the home indicator, so `--bottom-inset` drops to 0. Returns the
 * function that stops it.
 */
export function followKeyboard(): () => void {
  const viewport = window.visualViewport
  if (!viewport) return () => {}
  const root = document.documentElement

  const update = () => {
    const covered = Math.round(window.innerHeight - viewport.height)
    if (viewport.scale <= ZOOMED_IN && covered >= SMALLEST_KEYBOARD_PX) {
      root.style.setProperty('--keyboard-height', `${covered}px`)
      root.style.setProperty('--bottom-inset', '0px')
      // iOS scrolls the page to show the field; the app now ends above
      // the keyboard, so its own area scrolls the field into view instead.
      if (window.scrollY !== 0) window.scrollTo(0, 0)
      requestAnimationFrame(() =>
        document.activeElement?.scrollIntoView({ block: 'nearest' }),
      )
    } else {
      root.style.removeProperty('--keyboard-height')
      root.style.removeProperty('--bottom-inset')
    }
  }

  update()
  viewport.addEventListener('resize', update)
  return () => {
    viewport.removeEventListener('resize', update)
    root.style.removeProperty('--keyboard-height')
    root.style.removeProperty('--bottom-inset')
  }
}
