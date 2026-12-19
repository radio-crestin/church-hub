import { authorNames } from './authorNames'
import { cleanTopic } from './cleanTopic'
import { deleteMemoryRows } from './deleteMemoryRows'
import { listMemoryRows } from './listMemoryRows'
import { memoryChanged } from './memoryChanged'
import { ROW_HEADINGS } from './memoryText'
import { nextPosition } from './nextPosition'
import { rowKey } from './rowKey'
import { stripRowMarks } from './stripRowMarks'
import { todayDate } from './todayDate'
import type { MemoryRow, MemoryTarget, RowSection } from './types'
import { upsertMemoryRow } from './upsertMemoryRow'
import { upsertRemovedKeys } from './upsertRemovedKeys'
import { getDatabase } from '../../../db'
import { MixingInputError } from '../console/mixingErrors'

export type RowChange =
  | { action: 'edit'; text: string; topic?: string }
  | { action: 'delete' | 'pin' | 'unpin' | 'history' | 'restore' }

/** Which row: by its id, or by its line exactly as the memory shows it. */
export type RowRef = { rowId: number } | { row: string }

const MOVES: Record<
  Exclude<RowChange['action'], 'edit' | 'delete'>,
  { from: RowSection[]; to: RowSection }
> = {
  pin: { from: ['observations'], to: 'pinned' },
  unpin: { from: ['pinned'], to: 'observations' },
  history: { from: ['pinned', 'observations'], to: 'history' },
  restore: { from: ['history'], to: 'observations' },
}

/**
 * A person edits, deletes, pins, unpins, moves to History or restores one
 * row. What they deleted, and the old text of what they rewrote, no agent
 * adds again; an agent's row they rewrote shows "edited by user".
 */
export function changeMemoryRow(
  target: MemoryTarget,
  ref: RowRef,
  change: RowChange,
): MemoryRow | null {
  const id = getDatabase().transaction((): number | null => {
    const rows = listMemoryRows(target)
    const found =
      'rowId' in ref
        ? rows.find((r) => r.id === ref.rowId)
        : rows.find((r) => r.line === ref.row.trim())
    if (!found) {
      throw new MixingInputError(
        'That row is no longer in the memory (it may have changed): read the memory again.',
      )
    }
    const names = authorNames(rows)
    if (change.action === 'delete') {
      deleteMemoryRows([found.id])
      upsertRemovedKeys(target, [rowKey(found.text, names)])
      return null
    }
    if (change.action === 'edit') {
      // The app sends the row's text back: it may still end with the marks the server adds.
      const text = stripRowMarks(change.text, names).text
      if (!text)
        throw new MixingInputError(
          'The observation is empty: delete it instead',
        )
      const topic = cleanTopic(change.topic ?? found.topic)
      const editedOn = found.author === 'user' ? found.editedOn : todayDate()
      upsertMemoryRow(target, { ...found, text, topic, editedOn })
      if (rowKey(text, names) !== rowKey(found.text, names))
        upsertRemovedKeys(target, [rowKey(found.text, names)])
      return found.id
    }
    const move = MOVES[change.action]
    if (!move.from.includes(found.section)) {
      throw new MixingInputError(
        `That row is in ${ROW_HEADINGS[found.section]}: it can't be moved with "${change.action}"`,
      )
    }
    return upsertMemoryRow(target, {
      ...found,
      section: move.to,
      position: nextPosition(rows),
    })
  })
  memoryChanged(target, true)
  return id === null
    ? null
    : (listMemoryRows(target).find((row) => row.id === id) ?? null)
}
