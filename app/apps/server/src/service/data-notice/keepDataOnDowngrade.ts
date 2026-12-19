import { existsSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

import { dismissDataNotice } from './dismissDataNotice'
import { isOlderVersion } from './isOlderVersion'
import { readDataNotice } from './readDataNotice'
import { readLastAppVersion } from './readLastAppVersion'
import { saveDataNotice } from './saveDataNotice'
import type { DataNotice } from './types'
import { copyDatabaseFile } from '../../db/copyDatabaseFile'
import { createLogger } from '../../utils/logger'

const logger = createLogger('data-notice')

/**
 * At startup, before migrations: when a newer Church Hub saved this data
 * (an older version was installed over it), keeps a copy of it next to
 * app.db, named like the version backups (`app-v<newer>-kept-<when>.db`)
 * so their cleanup and secret sealing cover it, and leaves a notice for the
 * administrator. This version then opens the data as it is: migrations
 * only add, so it shows what it knows. A notice about a downgrade from this
 * version or an older one is stale (the newer version is back) and goes.
 */
export async function keepDataOnDowngrade(
  databasePath: string,
  version: string,
): Promise<DataNotice | null> {
  const pending = readDataNotice()
  if (
    pending &&
    (pending.fromVersion === version ||
      isOlderVersion(pending.fromVersion, version))
  ) {
    dismissDataNotice()
  }

  const last = readLastAppVersion()
  if (!last || !existsSync(databasePath) || !isOlderVersion(version, last)) {
    return null
  }

  const at = new Date().toISOString()
  const keptIn = `app-v${last}-kept-${at.replace(/[:.]/g, '-')}.db`
  let kept: string | null = keptIn
  try {
    await copyDatabaseFile(databasePath, join(dirname(databasePath), keptIn))
    logger.warning(
      `Church Hub ${version} opens data saved by ${last}: kept a copy in ${keptIn}`,
    )
  } catch (error) {
    kept = null
    logger.error(
      `Church Hub ${version} opens data saved by ${last}, and copying ${basename(databasePath)} failed: ${error}`,
    )
  }
  const notice: DataNotice = {
    kind: 'downgrade',
    at,
    fromVersion: last,
    toVersion: version,
    keptIn: kept,
  }
  saveDataNotice(notice)
  return notice
}
