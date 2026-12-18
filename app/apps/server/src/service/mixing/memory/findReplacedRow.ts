import type { MemoryRow } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** The one current row (Pinned or Observations) whose line contains the text `replaces` gives. */
export function findReplacedRow(rows: MemoryRow[], query: string): MemoryRow {
  const q = query.trim().toLowerCase()
  if (!q)
    throw new MixingInputError(
      'replaces is empty: give part of the row it replaces',
    )
  const matches = rows.filter(
    (row) => row.section !== 'history' && row.line.toLowerCase().includes(q),
  )
  if (matches.length === 1 && matches[0]) return matches[0]
  if (matches.length === 0)
    throw new MixingInputError(`No observation row contains "${query}"`)
  throw new MixingInputError(
    `${matches.length} observation rows contain "${query}": give more of the row\n${matches.map((row) => row.line).join('\n')}`,
  )
}
