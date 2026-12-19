import { appendedNotes } from './appendedNotes'
import { changeStage } from './changeStage'
import type { StageMicInput } from './inputTypes'
import { mergeFields } from './mergeFields'
import { requireStageSource } from './requireStageSource'
import type { StageMic } from './types'
import { withProfileFields } from './withProfileFields'
import { MixingInputError } from '../console/mixingErrors'
import { slugify } from '../slugify'
import { uniqueId } from '../uniqueId'

/** Adds a mic to a room's stage (by name) or changes one (by id); returns it as saved and its notes before. */
export function setStageMic(
  roomId: string | undefined,
  given: StageMicInput,
  by: string,
): { mic: StageMic; notesBefore: string | undefined } {
  if (given.notes !== undefined && given.appendNote !== undefined)
    throw new MixingInputError(
      'Give either notes (replaces the whole text) or appendNote (adds one dated line), not both',
    )
  const { id, name, appendNote, ...fields } = withProfileFields(given)
  return changeStage(roomId, (stage) => {
    if (fields.sourceId) requireStageSource(stage, fields.sourceId)
    const existing = id ? stage.mics.find((m) => m.id === id) : undefined
    if (id && !existing && !name)
      throw new MixingInputError(
        `Mic "${id}" does not exist; give a name to create it`,
      )
    if (!id && !name)
      throw new MixingInputError(
        'A mic needs an id (to update) or a name (to create)',
      )
    const added = appendNote ? appendedNotes(existing, appendNote, by) : {}
    const base: StageMic = existing ?? {
      id: uniqueId(slugify(id ?? name ?? ''), (c) =>
        stage.mics.some((m) => m.id === c),
      ),
      name: name ?? '',
    }
    const mic = mergeFields(base, {
      ...fields,
      ...added,
      name: name ?? base.name,
    })
    stage.mics = existing
      ? stage.mics.map((m) => (m === existing ? mic : m))
      : [...stage.mics, mic]
    return { mic, notesBefore: existing?.notes }
  })
}
