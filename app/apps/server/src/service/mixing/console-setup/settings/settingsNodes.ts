import { settingField } from './settingField'
import type { ConsoleKind } from '../../types'
import type { Setting } from '../types'

/**
 * The scene nodes the settings touch, what a backup of them reads; on X Air
 * an effect slot's type and parameters together (a parameter's value is in
 * its effect's units, and loading another effect resets them all).
 */
export function settingsNodes(
  settings: Setting[],
  kind: ConsoleKind,
): string[] {
  const nodes = settings.flatMap((s) => {
    const field = settingField(s.address, kind)
    if (!field) return []
    const fx =
      kind === 'xair' ? /^\/fx\/([1-4])(\/par)?$/.exec(field.node) : null
    return fx ? [`/fx/${fx[1]}`, `/fx/${fx[1]}/par`] : [field.node]
  })
  return [...new Set(nodes)]
}
