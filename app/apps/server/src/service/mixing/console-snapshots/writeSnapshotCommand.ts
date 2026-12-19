import type { ConsoleSession } from '../console/consoleSession'

/**
 * Sends one of the console's snapshot commands (`/-snap/load`, `save`,
 * `delete`): commands the driver sends only when confirmed, which the
 * person did in the app's dialog (or by asking for it).
 */
export async function writeSnapshotCommand(
  session: ConsoleSession,
  command: 'load' | 'save' | 'delete',
  slot: number,
): Promise<void> {
  await session.driver.setParameter(`/-snap/${command}`, slot, {
    confirmed: true,
  })
}
