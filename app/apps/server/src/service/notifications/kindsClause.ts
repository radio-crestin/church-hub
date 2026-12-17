import type { NotificationKind } from './types'

/** `kind IN (?, ?)` for the kinds an account may see, with its values. */
export function kindsClause(kinds: readonly NotificationKind[]) {
  return {
    sql: `kind IN (${kinds.map(() => '?').join(', ')})`,
    values: [...kinds],
  }
}
