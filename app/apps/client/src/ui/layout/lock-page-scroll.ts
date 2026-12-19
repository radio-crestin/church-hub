/**
 * While the app shows, marks the document (`html[data-app-shell]`) so only
 * the app's own areas scroll: the page never moves under them, rubber-bands
 * or pulls to refresh (styles.css). An attribute, not `:root:has(.app-shell)`:
 * a `:has()` on the root made Chrome restyle the whole page on every DOM
 * change, seconds of frozen UI where slides fit their text.
 */
export function lockPageScroll() {
  const root = document.documentElement
  root.setAttribute('data-app-shell', '')
  return () => root.removeAttribute('data-app-shell')
}
