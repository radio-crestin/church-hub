import { dirname, join } from 'node:path'

import { getDatabasePath } from '../../../../../utils/paths'

/**
 * Where a console's pending measurement routing is kept: beside the
 * database whose change log holds the routing's change set.
 */
export function pendingRestoreFile(consoleId: string): string {
  const name = consoleId.replace(/[^\w.-]/g, '_')
  return join(
    dirname(getDatabasePath()),
    'mixing',
    'measure-restore',
    `${name}.json`,
  )
}
