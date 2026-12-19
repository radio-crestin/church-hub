import type { Room, SpeakerRole } from '../../rooms/types'

const HOUSE_ROLES: SpeakerRole[] = [
  'main-left',
  'main-right',
  'center',
  'sub',
  'fill',
]

/**
 * The buses the room's main, centre, sub and fill speakers hang on (the PA on
 * buses), of this console (a speaker on another saved console's output is
 * not its), within the console's buses.
 */
export function houseBuses(
  room: Room,
  consoleId: string | undefined,
  buses: number,
): number[] {
  const found = room.speakers.flatMap((s) => {
    const out = s.output
    if (!HOUSE_ROLES.includes(s.role) || out?.kind !== 'bus' || !out.number)
      return []
    if (out.deviceId && consoleId && out.deviceId !== consoleId) return []
    return out.number <= buses ? [out.number] : []
  })
  return [...new Set(found)].sort((a, b) => a - b)
}
