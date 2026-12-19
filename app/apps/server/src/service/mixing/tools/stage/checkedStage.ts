import { inputConflicts, notesShrinkWarning, readStage } from '../../stage'

/** A saved stage item with what looks wrong on the stage now (two things on one channel) and notes that shrank. */
export function checkedStage<T extends object>(
  roomId: string,
  saved: T,
  notes: {
    given: string | undefined
    before: string | undefined
    after: string | undefined
  },
) {
  const conflicts = inputConflicts(readStage(roomId))
  const shrank =
    notes.given === undefined
      ? undefined
      : notesShrinkWarning(notes.before, notes.after)
  return {
    ...saved,
    ...(conflicts.length > 0 && { inputConflicts: conflicts }),
    ...(shrank && { notesWarning: shrank }),
  }
}
