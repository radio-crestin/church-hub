import type { ChangeGroup } from '../../utils/groupChanges'
import type { SoundNote } from '../noteTypes'

export type LogItem =
  | { kind: 'group'; group: ChangeGroup; at: number }
  | { kind: 'note'; note: SoundNote; at: number }

/** Change groups (newest first) and sound notes together by time, newest first. */
export function interleaveNotes(
  groups: ChangeGroup[],
  notes: SoundNote[],
): LogItem[] {
  return [
    ...groups.map(
      (group): LogItem => ({
        kind: 'group',
        group,
        at: group.changes[0]?.at ?? 0,
      }),
    ),
    ...notes.map((note): LogItem => ({ kind: 'note', note, at: note.at })),
  ].sort((a, b) => b.at - a.at)
}
