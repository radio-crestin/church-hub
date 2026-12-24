/** The text a person sees in the element: no icons, no screen-reader text. */
export function visibleWords(element: HTMLElement): string {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  let words = ''
  while (walker.nextNode()) {
    const parent = walker.currentNode.parentElement
    if (!(parent instanceof HTMLElement)) continue
    // Hidden text has no box, and screen-reader text a box of one pixel.
    if (parent.offsetWidth <= 1 || parent.offsetHeight <= 1) continue
    if (getComputedStyle(parent).visibility !== 'visible') continue
    words += walker.currentNode.textContent
  }
  return words.replace(/\s+/g, ' ').trim()
}
