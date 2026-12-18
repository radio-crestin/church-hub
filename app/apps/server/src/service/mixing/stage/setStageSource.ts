import { appendedNotes } from './appendedNotes'
import { assertNoLoop } from './assertNoLoop'
import { changeStage } from './changeStage'
import type { StageSourceInput } from './inputTypes'
import { mergeFields } from './mergeFields'
import type { StageSource } from './types'
import { MixingInputError } from '../console/mixingErrors'
import { slugify } from '../slugify'
import { uniqueId } from '../uniqueId'

/** Adds a source to a room's stage (by name) or changes one (by id); returns it as saved and its notes before. */
export function setStageSource(
  roomId: string | undefined,
  given: StageSourceInput,
  by: string,
): { source: StageSource; notesBefore: string | undefined } {
  if (given.notes !== undefined && given.appendNote !== undefined)
    throw new MixingInputError(
      'Give either notes (replaces the whole text) or appendNote (adds one dated line), not both',
    )
  const { id, name, appendNote, inputs, ...fields } = given
  return changeStage(roomId, (stage) => {
    const existing = id ? stage.sources.find((s) => s.id === id) : undefined
    if (id && !existing && !name)
      throw new MixingInputError(
        `Source "${id}" does not exist; give a name to create it`,
      )
    if (!id && !name)
      throw new MixingInputError(
        'A source needs an id (to update) or a name (to create)',
      )
    const added = appendNote ? appendedNotes(existing, appendNote, by) : {}
    const base: StageSource = existing ?? {
      id: uniqueId(slugify(id ?? name ?? ''), (c) =>
        stage.sources.some((s) => s.id === c),
      ),
      name: name ?? '',
      kind: 'other',
    }
    const source = mergeFields(base, {
      ...fields,
      ...added,
      name: name ?? base.name,
      ...(inputs && {
        inputs: inputs.filter(
          (input, i) =>
            inputs.findIndex((other) => other.channel === input.channel) === i,
        ),
      }),
    })
    if (source.partOfId) assertNoLoop(stage, source.id, source.partOfId)
    stage.sources = existing
      ? stage.sources.map((s) => (s === existing ? source : s))
      : [...stage.sources, source]
    return { source, notesBefore: existing?.notes }
  })
}
