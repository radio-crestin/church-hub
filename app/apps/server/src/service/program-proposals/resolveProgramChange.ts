import { itemTitle } from './itemTitle'
import { KEY_LINE_MAX, type ProgramChange } from './types'
import { ProposalError, resolveProposalTarget } from '../proposals'
import type { ScheduleItem, ScheduleWithItems } from '../schedules/types'

type Input = Record<string, unknown>

const isId = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) > 0

/**
 * A request's change checked against the program as it is now: its items
 * exist, a song or a passage exists, a key is a short line. Titles are
 * kept with it, for the lists and the chat.
 * @throws ProposalError 400 for a malformed change, 404 for a missing item
 */
export function resolveProgramChange(
  input: unknown,
  schedule: ScheduleWithItems,
): ProgramChange {
  const change = (input ?? {}) as Input
  const item = (key: string) => findItem(schedule, change[key])
  const after = (key: string) =>
    change[key] == null ? null : findItem(schedule, change[key])
  switch (change.kind) {
    case 'add': {
      const target = resolveTarget(change.item)
      const afterItem = after('afterItemId')
      return {
        kind: 'add',
        item: target.target,
        title: target.title,
        afterItemId: afterItem?.id ?? null,
        afterTitle: afterItem ? itemTitle(afterItem) : null,
      }
    }
    case 'remove': {
      const removed = item('itemId')
      return { kind: 'remove', itemId: removed.id, title: itemTitle(removed) }
    }
    case 'move': {
      const moved = item('itemId')
      const afterItem = after('afterItemId')
      if (afterItem?.id === moved.id) {
        throw new ProposalError(400, 'An item moves after another item')
      }
      return {
        kind: 'move',
        itemId: moved.id,
        title: itemTitle(moved),
        afterItemId: afterItem?.id ?? null,
        afterTitle: afterItem ? itemTitle(afterItem) : null,
      }
    }
    case 'replace': {
      const replaced = item('itemId')
      const target = resolveTarget(change.item)
      return {
        kind: 'replace',
        itemId: replaced.id,
        title: itemTitle(replaced),
        item: target.target,
        newTitle: target.title,
      }
    }
    case 'key': {
      const songItem = item('itemId')
      if (!songItem.song) throw new ProposalError(400, 'Only a song has a key')
      return {
        kind: 'key',
        itemId: songItem.id,
        songId: songItem.song.id,
        title: songItem.song.title,
        fromKey: songItem.keyLine,
        keyLine: parseKeyLine(change.keyLine),
      }
    }
    default:
      throw new ProposalError(
        400,
        'change.kind must be add, remove, move, replace or key',
      )
  }
}

function findItem(schedule: ScheduleWithItems, id: unknown): ScheduleItem {
  if (!isId(id)) throw new ProposalError(400, 'An item id is a number')
  const found = schedule.items.find((item) => item.id === id)
  if (!found) throw new ProposalError(404, 'Item not found in this program')
  return found
}

/** A song or a passage, as the control room's proposals take them. */
function resolveTarget(input: unknown) {
  const resolved = resolveProposalTarget(input)
  const target =
    resolved.target.kind === 'song'
      ? { ...resolved.target, slideIndex: null }
      : resolved.target
  return { target, title: resolved.title }
}

function parseKeyLine(value: unknown): string {
  if (typeof value !== 'string') throw new ProposalError(400, 'keyLine is text')
  const keyLine = value.trim()
  if (!keyLine || keyLine.length > KEY_LINE_MAX) {
    throw new ProposalError(400, `A key has 1 to ${KEY_LINE_MAX} characters`)
  }
  return keyLine
}
