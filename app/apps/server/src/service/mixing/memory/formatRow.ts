import { agentMarkName } from './agentMarkName'
import { cleanTopic } from './cleanTopic'
import { oneLine } from './oneLine'
import type { MemoryRow } from './types'

type RowParts = Pick<
  MemoryRow,
  'date' | 'topic' | 'text' | 'author' | 'agent' | 'editedOn'
>

/** "- 2026-12-17 · feedback · 2.5 kHz rings on the pulpit mic (Claude Code; edited by user 2026-12-18)" */
export function formatRow(row: RowParts): string {
  const by = row.author === 'user' ? 'user' : agentMarkName(row.agent)
  const edited = row.editedOn ? `; edited by user ${row.editedOn}` : ''
  return `- ${row.date} · ${cleanTopic(row.topic)} · ${oneLine(row.text)} (${by}${edited})`
}
