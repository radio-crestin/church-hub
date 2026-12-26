import type { MatchTiers } from './buildMatchTiers'
import type { Turns } from '../../utils/takeTurns'

/**
 * Runs the strict tiers narrowest first and keeps every new row, stopping as
 * soon as `wanted` rows are in hand: a later tier only adds weaker matches.
 * The loose tier runs only when no document holds every word. `fetch`
 * returns the rows of one FTS5 expression, best first.
 */
export async function collectCandidates<Row>(
  tiers: MatchTiers,
  wanted: number,
  fetch: (expression: string) => Row[] | Promise<Row[]>,
  idOf: (row: Row) => number,
  turns: Turns,
): Promise<Row[]> {
  const candidates = new Map<number, Row>()
  const add = async (expression: string) => {
    await turns.give()
    for (const row of await fetch(expression)) {
      const id = idOf(row)
      if (!candidates.has(id)) candidates.set(id, row)
    }
  }
  for (const expression of tiers.strict) {
    await add(expression)
    if (candidates.size >= wanted) break
  }
  if (candidates.size === 0 && tiers.loose) await add(tiers.loose)
  return Array.from(candidates.values())
}
