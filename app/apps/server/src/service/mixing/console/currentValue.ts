import type { ConsoleSession } from './consoleSession'
import { knownValue } from './knownValue'

/** A parameter's value as the console has it: from what it reported (strips), else asked (sends). */
export async function currentValue(
  session: ConsoleSession,
  address: string,
): Promise<string | number> {
  await session.driver.learnScale?.(address)
  const known = knownValue(session, address)
  if (known !== undefined) return known
  return (await session.driver.getParameter(address)).value
}
