import type { ConsoleSession } from './consoleSession'

/**
 * Asks the console for a value as Church Hub's own read: its answer, which
 * reaches the change watch too, is nobody's move of the parameter
 * (OwnWrites), for a second after it comes or fails. The answer is kept as
 * the session's value.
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
