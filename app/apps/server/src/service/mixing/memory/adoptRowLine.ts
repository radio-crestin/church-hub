import { agentMarkName } from './agentMarkName'
import { parseRowLine } from './parseRowLine'
import { stripRowMarks } from './stripRowMarks'
import type { MemoryRow, RowInput } from './types'

type AdoptedRow = Omit<RowInput, 'section' | 'position'>

/**
 * One row line of a memory a person saved: a row as it was stays itself
 * (taken out of `unused`); a changed one counts as theirs: a person's row, or
 * an agent's row "edited by user" today. A line that isn't a row becomes a
 * person's row about "note".
 */
export function adoptRowLine(
  line: string,
  unused: MemoryRow[],
  names: string[],
  today: string,
): AdoptedRow {
  const known = unused.findIndex((row) => row.line === line.trim())
  if (known >= 0) return unused.splice(known, 1)[0] as MemoryRow
  const parsed = parseRowLine(line, names)
  if (!parsed) {
    const text = line.trim().replace(/^-\s*/, '')
    return {
      date: today,
      topic: 'note',
      text: stripRowMarks(text, names).text || text,
      author: 'user',
      agent: null,
      editedOn: null,
    }
  }
  const { date, topic } = parsed
  const text = stripRowMarks(parsed.text, names).text || parsed.text
  if (parsed.by === undefined || parsed.by === 'user') {
    return { date, topic, text, author: 'user', agent: null, editedOn: null }
  }
  const by = parsed.by
  const agent =
    unused.find(
      (row) => row.author === 'agent' && agentMarkName(row.agent) === by,
    )?.agent ?? by
  return {
    date,
    topic,
    text,
    author: 'agent',
    agent,
    editedOn: parsed.editedOn ?? today,
  }
}
