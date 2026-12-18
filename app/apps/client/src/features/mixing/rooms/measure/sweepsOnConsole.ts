import type { Room } from '../types'

/** Whether a chosen speaker is fed by the console: its sweep then needs a console channel to enter on. */
export function sweepsOnConsole(room: Room, speakerIds: string[]): boolean {
  return room.speakers.some(
    (s) =>
      speakerIds.includes(s.id) &&
      s.output !== undefined &&
      s.output.kind !== 'usb-interface',
  )
}
