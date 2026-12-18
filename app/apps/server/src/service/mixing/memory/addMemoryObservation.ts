import { authorNames } from './authorNames'
import { findReplacedRow } from './findReplacedRow'
import { formatRow } from './formatRow'
import { isPersonRow } from './isPersonRow'
import { listMemoryRows } from './listMemoryRows'
import { listRemovedKeys } from './listRemovedKeys'
import { memoryChanged } from './memoryChanged'
import { nextPosition } from './nextPosition'
import { rowKey } from './rowKey'
import { strippedNote } from './strippedNote'
import { stripRowMarks } from './stripRowMarks'
import { todayDate } from './todayDate'
import type { MemoryTarget, RowAuthor } from './types'
import { upsertMemoryRow } from './upsertMemoryRow'
import { getDatabase } from '../../../db'
import { MixingInputError } from '../console/mixingErrors'

export interface NewObservation {
  text: string
  topic: string
  /** Part of the current row this one replaces: that row moves to History. */
  replaces?: string
}

export interface AddedObservation {
  /** The row as the memory shows it. */
  row: string
  rowId: number
  /** The row moved to History, when `replaces` named one. */
  movedToHistory?: string
  /** The same row was already there: nothing added. */
  duplicate?: string
  /** The text carried marks the server adds itself, and they were taken off. */
  note?: string
}

/**
 * Adds an observation row. `replaces` moves one current row to History and
 * the new row says so. An agent can't replace a row a person wrote or
 * edited, nor add one a person deleted or rewrote; an exact duplicate is not added.
 */
export function addMemoryObservation(
  target: MemoryTarget,
  observation: NewObservation,
  by: RowAuthor,
): AddedObservation {
  const added = getDatabase().transaction((): AddedObservation => {
    const rows = listMemoryRows(target)
    const names = authorNames(rows, by.agent)
    const given = stripRowMarks(observation.text, names)
    if (!given.text) throw new MixingInputError('The observation is empty')
    const byAgent = by.author === 'agent'
    if (byAgent && listRemovedKeys(target).has(given.text.toLowerCase())) {
      throw new MixingInputError(
        "The user deleted or rewrote this observation: don't add it again. If you disagree, add a new observation saying why.",
      )
    }
    const retired =
      observation.replaces === undefined
        ? undefined
        : findReplacedRow(rows, observation.replaces)
    if (retired && byAgent && isPersonRow(retired)) {
      throw new MixingInputError(
        "The user wrote or edited that row: don't replace it. If you disagree, add a new observation saying why.",
      )
    }
    const text = retired
      ? `${given.text} (replaces the ${retired.date} ${retired.topic} row, now in History)`
      : given.text
    const row = {
      section: 'observations' as const,
      date: todayDate(),
      topic: observation.topic,
      text,
      ...by,
      editedOn: null,
    }
    const extra =
      given.removed.length > 0 ? { note: strippedNote(given.removed) } : {}
    const same = rows.find(
      (r) =>
        r.section !== 'history' &&
        rowKey(r.text, names) === rowKey(text, names),
    )
    if (!retired && same) {
      return {
        row: same.line,
        rowId: same.id,
        duplicate: 'This row was already there: nothing added.',
        ...extra,
      }
    }
    const position = nextPosition(rows)
    if (retired)
      upsertMemoryRow(target, { ...retired, section: 'history', position })
    const rowId = upsertMemoryRow(target, { ...row, position: position + 1 })
    return {
      row: formatRow(row),
      rowId,
      ...(retired && { movedToHistory: retired.line }),
      ...extra,
    }
  })
  if (!added.duplicate) memoryChanged(target, by.author === 'user')
  return added
}
