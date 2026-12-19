import { changeRoom } from './changeRoom'
import type { Speaker } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** Removes a speaker; returns the room's speakers left. */
export function removeSpeaker(roomId: string, speakerId: string): Speaker[] {
  return changeRoom(roomId, (room) => {
    if (!room.speakers.some((s) => s.id === speakerId)) {
      throw new MixingInputError(
        `No speaker "${speakerId}". The speakers: ${room.speakers.map((s) => s.id).join(', ') || 'none'}`,
      )
    }
    room.speakers = room.speakers.filter((s) => s.id !== speakerId)
  }).speakers
}
