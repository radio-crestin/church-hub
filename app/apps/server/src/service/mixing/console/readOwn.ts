import type { ConsoleSession } from './consoleSession'

/**
 * Asks the console for a value as Church Hub's own read (OwnWrites): its
 * answer is nobody's move of the parameter. Settled once answered or failed,
 * so the next real move of it is the operator's.
 */
export async function readOwn(
  session: ConsoleSession,
  address: string,
): Promise<string | number> {
  session.ownWrites.announce([address])
  try {
    const answer = await session.driver.getParameter(address)
    session.values.set(address, answer.value)
    return answer.value
  } finally {
    session.ownWrites.settle([address])
  }
}
