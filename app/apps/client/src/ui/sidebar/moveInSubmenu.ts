import type { KeyboardEvent } from 'react'

const ROW = '[data-submenu-row]'

/** A submenu's rows, in order. */
export function submenuRows(list: ParentNode | null): HTMLElement[] {
  return list ? [...list.querySelectorAll<HTMLElement>(ROW)] : []
}

/**
 * The arrow keys inside a sidebar submenu: up and down along its rows (Home
 * and End to the ends); left, or up from the first row, back to what opened
 * it (`back`). Enter follows the focused row, as any link.
 */
export function moveInSubmenu(
  event: KeyboardEvent<HTMLElement>,
  back: () => void,
) {
  const rows = submenuRows(event.currentTarget)
  const at = rows.indexOf(event.target as HTMLElement)
  if (at < 0) return
  const goBack =
    event.key === 'ArrowLeft' || (event.key === 'ArrowUp' && at === 0)
  const next = {
    ArrowDown: rows[at + 1],
    ArrowUp: rows[at - 1],
    Home: rows[0],
    End: rows.at(-1),
  }[event.key]
  if (!goBack && !next) return
  event.preventDefault()
  if (goBack) back()
  else next?.focus()
}
