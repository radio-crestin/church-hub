import { getDefaultSidebarItemSettings } from '../constants'
import type { SidebarConfiguration } from '../types'

/**
 * A configuration from before Automations was a page (v0.1.120), with it
 * right above Mixing: at the end, where Mixing stays last, or beside it where
 * someone put it by hand.
 */
export function withAutomationsPlaced(
  config: SidebarConfiguration,
): SidebarConfiguration {
  if (config.items.some((item) => item.id === 'automations')) return config
  const mixing = config.items.find((item) => item.id === 'mixing')
  const last = Math.max(...config.items.map((item) => item.order), -1)
  return {
    ...config,
    items: [
      ...config.items,
      {
        id: 'automations',
        type: 'builtin',
        builtinId: 'automations',
        order: mixing?.group ? mixing.order - 0.5 : last + 1,
        group: mixing?.group,
        isVisible: true,
        settings: getDefaultSidebarItemSettings('automations'),
      },
    ],
  }
}
