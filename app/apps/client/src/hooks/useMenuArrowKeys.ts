import { type RefObject, useEffect } from 'react'

const ITEMS = '[role="menuitem"],[role="menuitemradio"]'
const KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End']

/**
 * While `isOpen`, the menu in `menuRef` has the arrow keys: focus starts on
 * its checked item (else its first), and ArrowUp/ArrowDown/Home/End move it
 * between items. They are taken in the capture phase and stopped there, so
 * the page's own arrows (the next slide) don't move behind the menu.
 */
export function useMenuArrowKeys(
  isOpen: boolean,
  menuRef: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!isOpen) return
    const items = () =>
      Array.from(menuRef.current?.querySelectorAll<HTMLElement>(ITEMS) ?? [])
    const checked = items().find((item) => item.ariaChecked === 'true')
    ;(checked ?? items()[0])?.focus({ preventScroll: true })

    const move = (event: KeyboardEvent) => {
      if (!KEYS.includes(event.key)) return
      event.preventDefault()
      event.stopPropagation()
      const all = items()
      if (all.length === 0) return
      const at = all.indexOf(document.activeElement as HTMLElement)
      const last = all.length - 1
      const down = event.key === 'ArrowDown'
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? last
            : at === -1
              ? down
                ? 0
                : last
              : (at + (down ? 1 : -1) + all.length) % all.length
      all[next]?.focus()
    }
    window.addEventListener('keydown', move, true)
    return () => window.removeEventListener('keydown', move, true)
  }, [isOpen, menuRef])
}
