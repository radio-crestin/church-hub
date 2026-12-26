import type { ResolvedMenuItem } from '../types'

/**
 * The sidebar's pages with Settings right below Mixing, in Mixing's group;
 * with no Mixing in the list, Settings is the last page.
 */
export function withSettingsPlaced(
  items: ResolvedMenuItem[],
  settings: ResolvedMenuItem,
): ResolvedMenuItem[] {
  const mixing = items.find((item) => item.id === 'mixing')
  if (!mixing) return [...items, settings]
  return items.flatMap((item) =>
    item === mixing ? [item, { ...settings, group: mixing.group }] : [item],
  )
}
