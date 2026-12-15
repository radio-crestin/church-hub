/** The on-screen box a scroller shows its content in. */
export function visibleScrollBox(scroller: HTMLElement) {
  if (scroller === document.scrollingElement) {
    return { top: 0, bottom: window.innerHeight }
  }
  const { top, bottom } = scroller.getBoundingClientRect()
  return { top, bottom }
}
