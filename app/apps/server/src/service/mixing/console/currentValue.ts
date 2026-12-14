import type { ConsoleSession } from './consoleSession'

/** A parameter's value as the console has it: from what it reported (strips), else asked (sends). */
export async function currentValue(
  session: ConsoleSession,
  address: string,
): Promise<string | number> {
  const known = session.values.get(address)
  if (known !== undefined) return known
  return (await session.driver.getParameter(address)).value
}
