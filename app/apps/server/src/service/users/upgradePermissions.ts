import type { Permission } from './types'

/**
 * Permissions split in two: holding the old one holds both. v0.1.110 to
 * v0.1.113 merged Mixing's view and control into `mixing.use`; the Mixing
 * workspace keeps them apart again (a view never changes the computer).
 */
const SPLIT: Record<string, readonly Permission[]> = {
  'mixing.use': ['mixing.view', 'mixing.control'],
}

/**
 * 2026-12-15 00:00 UTC: Music, Livestream and Live translation left
 * `settings.view` for a permission of their own.
 */
export const PAGE_PERMISSIONS_SINCE = 1797292800

const PAGES_LEFT_SETTINGS: readonly Permission[] = [
  'music.use',
  'livestream.use',
  'live_translation.use',
]

/**
 * A role's or user's permissions as this version names them:
 * - `mixing.use` becomes `mixing.view` and `mixing.control` again;
 * - one that could open the pages `settings.view` used to open (it holds
 *   `settings.view` and was last edited before they left it) gets their
 *   permissions. One edited since may have had them taken away on purpose.
 *
 * Runs on every device's upgrade and on every role or user pulled from the
 * church's other devices, so a device still on an older version can't take
 * them away by sending the old names.
 */
export function upgradePermissions(
  permissions: readonly string[],
  updatedAt: number,
): string[] {
  const upgraded = new Set<string>(
    permissions.flatMap((permission) => SPLIT[permission] ?? permission),
  )
  if (upgraded.has('settings.view') && updatedAt < PAGE_PERMISSIONS_SINCE) {
    for (const permission of PAGES_LEFT_SETTINGS) upgraded.add(permission)
  }
  return [...upgraded]
}
