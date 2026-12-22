import { groupOf } from './sidebarGroups'
import type { SidebarConfiguration, SidebarMenuItem } from '../types'

/** The pages that came before Mixing in Live, where it stood until v0.1.117. */
const LIVE_PAGES_BEFORE_MIXING = ['present', 'chat']

/**
 * The configuration with Mixing as the sidebar's last page, the church's own
 * pages before it too, unless someone put it elsewhere: by hand it has a
 * `group` (see `keepMixingPlace`), and before v0.1.118 it was moved ahead of
 * the other Live pages. `openOrder` keeps the place it had for choosing the
 * page opened first.
 */
export function withMixingPlaced(
  config: SidebarConfiguration,
): SidebarConfiguration {
  const mixing = config.items.find((item) => item.id === 'mixing')
  if (!mixing || mixing.group) return config

  const others = config.items.filter((item) => item !== mixing)
  const movedAhead = others.some(
    (item) =>
      LIVE_PAGES_BEFORE_MIXING.includes(item.id) &&
      groupOf(item) === 'live' &&
      item.order > mixing.order,
  )
  const placed: SidebarMenuItem = movedAhead
    ? { ...mixing, group: 'live' }
    : {
        ...mixing,
        order: Math.max(...others.map((item) => item.order), -1) + 1,
        openOrder: mixing.openOrder ?? mixing.order - 0.5,
      }
  return { ...config, items: [...others, placed] }
}

/**
 * Pages just rearranged by hand (`movedId` moved): Mixing keeps the place it
 * has now, in the section it is in, unless that is still the last one.
 */
export function keepMixingPlace(
  items: SidebarMenuItem[],
  movedId: string,
): SidebarMenuItem[] {
  return items.map((item) => {
    if (item.id !== 'mixing') return item
    const isLast = items.every((other) => other.order <= item.order)
    return {
      ...item,
      group: isLast ? item.group : groupOf(item),
      openOrder: movedId === 'mixing' ? undefined : item.openOrder,
    }
  })
}
