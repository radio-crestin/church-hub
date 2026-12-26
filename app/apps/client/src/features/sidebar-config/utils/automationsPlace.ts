import { getDefaultSidebarItemSettings } from '../constants'
import type { SidebarConfiguration } from '../types'

/**
 * A configuration from before Automations was a page (v0.1.120), with it
 * right above Mixing in Tools; someone who moved Mixing to another section
 * keeps the order they made there, and finds Automations last in Tools.
 */
export function withAutomationsPlaced(
  config: SidebarConfiguration,
): SidebarConfiguration {
  if (config.items.some((item) => item.id === 'automations')) return config
  const mixing = config.items.find((item) => item.id === 'mixing')
  const besideMixing = mixing?.group === 'tools'
  const last = Math.max(...config.items.map((item) => item.order), -1)
  return {
    ...config,
    items: [
      ...config.items,
      {
        id: 'automations',
        type: 'builtin',
        builtinId: 'automations',
        order: besideMixing ? mixing.order - 0.5 : last + 1,
        ...(besideMixing && { group: 'tools' }),
        isVisible: true,
        settings: getDefaultSidebarItemSettings('automations'),
      },
    ],
  }
}
