import type { ConsoleSession } from '../console/consoleSession'
import { mixingLogger } from '../logger'

/** One of the console's `/-snap` leaves as text; empty when it doesn't answer. */
export async function readSnapshotText(
  session: ConsoleSession,
  address: string,
): Promise<string> {
  try {
    return String((await session.driver.getParameter(address)).value)
  } catch (error) {
    mixingLogger.debug('The console did not answer', { address, error })
    return ''
  }
}
