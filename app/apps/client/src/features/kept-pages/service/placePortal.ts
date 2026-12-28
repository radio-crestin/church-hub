import type { PagePortalPlace } from '../types'

/** Puts a portal's box where it goes, unless it is there: moving it would scroll it to its start again. */
export function putPortal(box: HTMLElement, place: PagePortalPlace): void {
  if (box.parentNode !== place.container) place.container.append(box)
  place.onTaken ??= place.onPut?.()
}

export function takePortalAway(box: HTMLElement, place: PagePortalPlace): void {
  box.remove()
  place.onTaken?.()
  place.onTaken = undefined
}
