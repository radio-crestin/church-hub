import { ALL_PERMISSIONS, type BuiltInPermission } from './permissions'

/**
 * A terminal runs a shell on this computer, so its permissions are granted on
 * purpose, one account at a time: no role template includes them, and an
 * administrator needs none.
 */
export const TERMINAL_PERMISSIONS: readonly BuiltInPermission[] = [
  'mixing.terminals_watch',
  'mixing.terminals_run',
]

/** What makes an administrator: every permission but a terminal's. */
export const ADMINISTRATOR_PERMISSIONS = ALL_PERMISSIONS.filter(
  (permission) => !TERMINAL_PERMISSIONS.includes(permission),
)
