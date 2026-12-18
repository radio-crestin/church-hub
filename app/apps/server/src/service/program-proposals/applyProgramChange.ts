import type { ProgramChange, ProgramItemTarget } from './types'
import { getRawDatabase } from '../../db'
import { ProposalError } from '../proposals'
import {
  addItemToSchedule,
  getScheduleById,
  removeItemFromSchedule,
  reorderScheduleItems,
} from '../schedules'
import type { AddToScheduleInput, ScheduleWithItems } from '../schedules/types'

/**
 * Applies an approved change to its program, in one transaction. A change
 * whose items are gone, or moved elsewhere, since it was proposed is stale:
 * nothing is applied. A key change is applied by the caller (the song's
 * history needs its editor).
 * @throws ProposalError 404 for a deleted program, 409 for a stale change
 */
export function applyProgramChange(
  scheduleId: number,
  change: Exclude<ProgramChange, { kind: 'key' }>,
): void {
  getRawDatabase().transaction(() => {
    const schedule = getScheduleById(scheduleId)
    if (!schedule) throw new ProposalError(404, 'Program not found')
    const has = (itemId: number | null) =>
      itemId === null || schedule.items.some((item) => item.id === itemId)
    const stale = () => {
      throw new ProposalError(
        409,
        'The program changed since this was proposed',
      )
    }
    switch (change.kind) {
      case 'add':
        if (!has(change.afterItemId)) stale()
        add(scheduleId, change.item, change.afterItemId)
        return
      case 'remove':
        if (!has(change.itemId)) stale()
        remove(scheduleId, change.itemId)
        return
      case 'move':
        if (!has(change.itemId) || !has(change.afterItemId)) stale()
        move(schedule, change.itemId, change.afterItemId)
        return
      case 'replace':
        if (!has(change.itemId)) stale()
        add(scheduleId, change.item, change.itemId)
        remove(scheduleId, change.itemId)
    }
  })()
}

function add(
  scheduleId: number,
  target: ProgramItemTarget,
  afterItemId: number | null,
): void {
  const input: AddToScheduleInput = {
    scheduleId,
    afterItemId: afterItemId ?? undefined,
  }
  if (target.kind === 'song') input.songId = target.songId
  else {
    const { kind: _kind, ...passage } = target
    input.biblePassage = passage
  }
  if (!addItemToSchedule(input)) throw new Error('Could not add the item')
}

function remove(scheduleId: number, itemId: number): void {
  if (!removeItemFromSchedule(scheduleId, itemId)) {
    throw new Error('Could not remove the item')
  }
}

function move(
  schedule: ScheduleWithItems,
  itemId: number,
  afterItemId: number | null,
): void {
  const ids = schedule.items
    .map((item) => item.id)
    .filter((id) => id !== itemId)
  ids.splice(afterItemId === null ? 0 : ids.indexOf(afterItemId) + 1, 0, itemId)
  if (!reorderScheduleItems(schedule.id, { itemIds: ids })) {
    throw new Error('Could not move the item')
  }
}
