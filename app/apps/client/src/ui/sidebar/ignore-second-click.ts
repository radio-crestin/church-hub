import type { MouseEvent } from 'react'

/**
 * On the sidebar's list, the second click of a double click on a page opens
 * nothing: the first may have closed a submenu lying over another row, which
 * is under the pointer then.
 */
export function ignoreSecondClick(event: MouseEvent) {
  if (event.detail < 2 || !(event.target as Element).closest('a')) return
  event.preventDefault()
  event.stopPropagation()
}
