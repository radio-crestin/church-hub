import { type SettingItem, settingItem } from './settingItem'
import type { ConsoleSetting } from '../types'

export interface ItemGroup {
  /** `band:1`, `send:5`, `item:2`; '' for the settings of no numbered item. */
  id: string
  item: SettingItem | null
  settings: ConsoleSetting[]
}

/** A section's settings under the band, send or numbered item they belong to, in the console's order. */
export function groupByItem(settings: ConsoleSetting[]): ItemGroup[] {
  const groups = new Map<string, ItemGroup>()
  for (const setting of settings) {
    const item = settingItem(setting)
    const id = item ? `${item.kind}:${item.number}` : ''
    const group = groups.get(id) ?? { id, item, settings: [] }
    group.settings.push(setting)
    groups.set(id, group)
  }
  return [...groups.values()]
}
