import type { ConsoleSession } from './consoleSession'

/**
 * What the console last said a parameter is, as it would say it now: a WING's
 * value kept from a scene is rounded, or read before the WING gave its scale,
 * and neither is a change. Undefined when it never said.
 */
export function knownValue(
  session: ConsoleSession,
  address: string,
): string | number | undefined {
  const known = session.values.get(address)
  if (known === undefined) return undefined
  return session.driver.onScale?.(address, known) ?? known
}
