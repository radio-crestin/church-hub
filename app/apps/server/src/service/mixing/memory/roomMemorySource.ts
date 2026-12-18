import type { MemorySource } from './types'
import { requireRoom } from '../rooms/requireRoom'
import { roomFacts } from '../rooms/roomFacts'

/** A room's memory (the active console's room by default). */
export function roomMemorySource(roomId?: string): MemorySource {
  const room = requireRoom(roomId)
  return {
    target: { scope: 'room', key: room.id },
    title: `Room memory: ${room.name}`,
    what: `what has been learned about the room "${room.name}" (its sound, speakers, mics and the band), kept across sessions.`,
    when: 'at the start of every session in this room (room_memory_get), and at the end to add what you learned (room_memory_add_observation).',
    getTool: `room_memory_get (roomId "${room.id}")`,
    label: `memory of the room "${room.name}"`,
    sections: () => [{ heading: 'The room', body: roomFacts(room) }],
  }
}
