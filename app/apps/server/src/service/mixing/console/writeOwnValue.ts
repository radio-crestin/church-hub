import type { ParameterValue } from '@church-hub/mixer-osc'

import { type ConsoleSession, recordValue } from './consoleSession'

/**
 * Writes one value Church Hub sets outside the change log (a listen's solo
 * switches): stored as the console took it, and its echo known as Church
 * Hub's own, so the session never keeps a value the console no longer has.
 */
export async function writeOwnValue(
  session: ConsoleSession,
  address: string,
  value: string | number,
): Promise<ParameterValue> {
  session.ownWrites.announce([address])
  const written = await session.driver.setParameter(address, value)
  session.ownWrites.confirm(address, written.value)
  recordValue(session, written)
  return written
}
