import { settingsNodes } from './settings/settingsNodes'
import type { Setting } from './types'
import type { ConsoleSession } from '../console/consoleSession'

/**
 * The console's own scene lines (.scn) for every node the settings touch,
 * read in one go: what a setup keeps before it writes (undo writes it back),
 * and what apply and undo compare against. The whole console is kept besides
 * as a backup in Mixing › Snapshots (takeScene).
 */
export function readSetupBackup(
  session: ConsoleSession,
  settings: Setting[],
): Promise<string[]> {
  return session.driver.getSnapshotScnNodes(
    settingsNodes(settings, session.address.kind),
  )
}
