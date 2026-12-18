import { MixingInputError } from '../../console/mixingErrors'
import type { Room, Speaker } from '../../rooms/types'

/** The speakers asked for, in order, or every speaker with an output. */
export function pickSpeakers(room: Room, ids?: string[]): Speaker[] {
  if (!ids) {
    const routed = room.speakers.filter((s) => s.output)
    if (routed.length === 0) {
      throw new MixingInputError(
        `No speaker in ${room.name} has an output yet: set it with room_set_speaker`,
      )
    }
    return routed
  }
  return ids.map((id) => {
    const speaker = room.speakers.find((s) => s.id === id)
    if (!speaker) {
      throw new MixingInputError(
        `No speaker "${id}" in ${room.name}: ${room.speakers.map((s) => s.id).join(', ') || 'none'}`,
      )
    }
    return speaker
  })
}
