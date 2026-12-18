import { settingField } from './settingField'
import type { ConsoleKind } from '../../types'
import type { Setting } from '../types'

/** The scene nodes the settings touch (X Air effect parameters with their slot's type node): what a backup of them reads. */
export function settingsNodes(
  settings: Setting[],
  kind: ConsoleKind,
): string[] {
  const nodes = settings.flatMap((s) => {
    const field = settingField(s.address, kind)
    if (!field) return []
    const fx = kind === 'xair' ? /^\/fx\/([1-4])\/par$/.exec(field.node) : null
    return fx ? [`/fx/${fx[1]}`, field.node] : [field.node]
  })
  return [...new Set(nodes)]
}
