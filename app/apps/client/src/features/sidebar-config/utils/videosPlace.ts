import { BUILTIN_ITEMS, getDefaultSidebarItemSettings } from '../constants'
import type { SidebarConfiguration } from '../types'

/**
 * A saved menu from before the Videos page gets it right under the Live
 * Stream page, whose videos it shows: in its group, and hidden where the
 * church hides that one.
 */
export function withVideosPlaced(
  config: SidebarConfiguration,
): SidebarConfiguration {
  const { id } = BUILTIN_ITEMS.videos
  const livestream = config.items.find((item) => item.id === 'livestream')
  if (!livestream || config.items.some((item) => item.id === id)) return config
  return {
    ...config,
    items: [
      ...config.items,
      {
        id,
        type: 'builtin',
        builtinId: id,
        order: livestream.order + 0.5,
        isVisible: livestream.isVisible,
        group: livestream.group,
        settings: getDefaultSidebarItemSettings(id),
      },
    ],
  }
}
