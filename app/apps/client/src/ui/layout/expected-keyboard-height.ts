const STORAGE_KEY = 'church-hub-keyboard-height'
/** An iPhone's keyboard with its suggestions and the bar above it, of the screen's height. */
const IPHONE_SHARE = 0.47

interface SeenKeyboard {
  /** The window it was seen on: another one, held sideways, has another keyboard. */
  width: number
  height: number
}

function seenKeyboard(): SeenKeyboard | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
  } catch {
    return null
  }
}

/** Remembers how much of the page this phone's keyboard covers. */
export function rememberKeyboardHeight(height: number): void {
  const seen: SeenKeyboard = { width: window.innerWidth, height }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seen))
  } catch {
    // No storage (a private window): the next keyboard is a guess again.
  }
}

/**
 * How much of a page `pageHeight` tall the keyboard about to open will cover:
 * as much as the last one here; before the first, an iPhone's usual share. 0
 * where it isn't known, or doesn't cover the page (it ends above the keyboard).
 */
export function expectedKeyboardHeight(pageHeight: number): number {
  const seen = seenKeyboard()
  if (seen?.width === window.innerWidth) return seen.height
  const isPortrait = pageHeight > window.innerWidth
  return isPortrait && /iPhone/.test(navigator.userAgent)
    ? Math.round(pageHeight * IPHONE_SHARE)
    : 0
}
