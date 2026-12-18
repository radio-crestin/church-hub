import { settingsNodes } from './settings/settingsNodes'
import type { Setting } from './types'
import type { ConsoleSession } from '../console/consoleSession'

/**
 * The console's own scene lines (.scn) for every node the settings touch,
 * read in one go: the backup a setup keeps before it writes, and what undo
 * compares against. Church Hub has no console backups of its own yet; when it
 * does, this is where a setup takes one.
 */
export function readSetupBackup(
  session: ConsoleSession,
  settings: Setting[],
): Promise<string[]> {
  return session.driver.getSnapshotScnNodes(
    settingsNodes(settings, session.address.kind),
  )
}
