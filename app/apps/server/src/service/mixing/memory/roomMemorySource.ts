import { requireRoom } from './requireRoom'
import type { MemorySource } from './types'
import { getActiveConsole } from '../tools/getActiveConsole'

/** A room's memory (the main room by default). Church Hub knows only its name and console for now. */
export function roomMemorySource(roomId?: string): MemorySource {
  const room = requireRoom(roomId)
  return {
    target: { scope: 'room', key: room.id },
    title: `Room memory: ${room.name}`,
    what: `what has been learned about the room "${room.name}" (its sound, speakers, mics and the band), kept across sessions.`,
    when: 'at the start of every session in this room (room_memory_get), and at the end to add what you learned (room_memory_add_observation).',
    getTool: `room_memory_get (roomId "${room.id}")`,
    label: `memory of the room "${room.name}"`,
    sections: () => {
      const active = getActiveConsole().console
      return [
        {
          heading: 'The room',
          body: [
            `- Name: ${room.name}`,
            `- Console: ${active ? `${active.name} (device memory: device_memory_get)` : 'none chosen'}`,
          ].join('\n'),
        },
      ]
    },
  }
}
