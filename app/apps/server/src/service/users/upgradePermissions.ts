import type { Permission } from './types'

/** Permissions merged into one: holding any old one holds the new one. */
const MERGED: Record<string, Permission> = {
  'mixing.view': 'mixing.use',
  'mixing.control': 'mixing.use',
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
 * - the merged mixing permissions become `mixing.use`;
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
  const upgraded = new Set(
    permissions.map((permission) => MERGED[permission] ?? permission),
  )
  if (upgraded.has('settings.view') && updatedAt < PAGE_PERMISSIONS_SINCE) {
    for (const permission of PAGES_LEFT_SETTINGS) upgraded.add(permission)
  }
  return [...upgraded]
}
