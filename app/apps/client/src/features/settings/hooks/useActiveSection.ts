import { type RefObject, useEffect } from 'react'

/** The closest ancestor of `element` that scrolls, else the page. */
function scrollParentOf(element: HTMLElement): HTMLElement {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node)
    const scrolls = overflowY === 'auto' || overflowY === 'scroll'
    if (scrolls && node.scrollHeight > node.clientHeight + 2) return node
  }
  return document.documentElement
}

/**
 * Marks the section card the operator is looking at (`data-active`): the last
 * of `content`'s cards whose top has passed the upper quarter of the pane
 * scrolling them, or the last one once scrolled to the end. Follows cards
 * that appear later.
 */
export function useActiveSection(content: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const list = content.current
    if (!list) return
    const update = () => {
      const scroller = scrollParentOf(list)
      const cards = Array.from(list.children)
      const top =
        scroller === document.documentElement
          ? 0
          : scroller.getBoundingClientRect().top
      const limit = top + scroller.clientHeight / 4
      let active = cards[0]
      for (const card of cards) {
        if (card.getBoundingClientRect().top <= limit) active = card
      }
      const scrollable = scroller.scrollHeight > scroller.clientHeight + 2
      if (
        scrollable &&
        scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2
      ) {
        active = cards.at(-1) ?? active
      }
      for (const card of cards) {
        card.toggleAttribute('data-active', card === active)
      }
    }
    let frame = 0
    const scheduleUpdate = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    }
    update()
    const observer = new MutationObserver(scheduleUpdate)
    observer.observe(list, { childList: true })
    // Scroll events don't bubble, but they reach a capturing listener.
    document.addEventListener('scroll', scheduleUpdate, {
      capture: true,
      passive: true,
    })
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('scroll', scheduleUpdate, { capture: true })
    }
  }, [content])
}
