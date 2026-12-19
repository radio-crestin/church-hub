import type { Room, Speaker } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** The room's speaker with this id; an error naming its speakers otherwise. */
export function requireSpeaker(room: Room, speakerId: string): Speaker {
  const speaker = room.speakers.find((s) => s.id === speakerId)
  if (speaker) return speaker
  throw new MixingInputError(
    `No speaker "${speakerId}". The speakers: ${room.speakers.map((s) => s.id).join(', ') || 'none'}`,
  )
}
