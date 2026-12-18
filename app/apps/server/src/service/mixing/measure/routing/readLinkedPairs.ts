import { parameterMeta } from '../../console/consoleParameters'
import { readMixValues } from '../../console/readMixValues'
import type { ConsoleKind } from '../../types'

/**
 * Which of these pairs are linked (`/config/buslink/1-2`, `/config/chlink/1-2`):
 * the odd numbers of the linked ones. Pairs the console doesn't have are left out.
 */
export async function readLinkedPairs(
  kind: ConsoleKind,
  what: 'bus' | 'ch',
  odds: number[],
): Promise<Set<number>> {
  const address = (odd: number) => `/config/${what}link/${odd}-${odd + 1}`
  const known = odds.filter((odd) => parameterMeta(kind, address(odd)))
  const values = await readMixValues(
    known.map((odd) => ({ target: { kind: 'console' }, param: address(odd) })),
  )
  return new Set(known.filter((_, i) => values[i] === true))
}
