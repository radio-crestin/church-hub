import { changeRoom } from './changeRoom'
import type { SpeakerInput } from './schemas'
import { slugify } from './slugify'
import { stripUndefined } from './stripUndefined'
import type { Speaker } from './types'
import { MixingInputError } from '../console/mixingErrors'

const CLEARABLE = ['profileId', 'group', 'servesPositionId'] as const

/**
 * Adds a speaker (its id made from its name) or changes the fields given of
 * one; null clears profileId, group and servesPositionId.
 */
export function upsertSpeaker(roomId: string, input: SpeakerInput): Speaker {
  let saved!: Speaker
  changeRoom(roomId, (room) => {
    const id = input.id ?? (input.name ? slugify(input.name) : undefined)
    if (!id) {
      throw new MixingInputError(
        'A speaker needs an id (to change it) or a name (to add it)',
      )
    }
    if (
      input.servesPositionId &&
      !room.micPositions.some((m) => m.id === input.servesPositionId)
    ) {
      throw new MixingInputError(
        `No mic position "${input.servesPositionId}" in this room`,
      )
    }
    const index = room.speakers.findIndex((s) => s.id === id)
    const was = room.speakers[index]
    if (!was && !input.name) {
      throw new MixingInputError(
        `No speaker "${id}" in this room; give a name to add it`,
      )
    }
    const merged = { ...was, ...stripUndefined(input), id } as Speaker
    for (const key of CLEARABLE) if (input[key] === null) delete merged[key]
    saved = { ...merged, role: merged.role ?? 'other' }
    if (was) room.speakers[index] = saved
    else room.speakers.push(saved)
  })
  return saved
}
