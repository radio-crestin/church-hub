import { micForAcoustics } from './micForAcoustics'
import { speakerForAcoustics } from './speakerForAcoustics'
import { roomGeometry } from '../../rooms/roomGeometry'
import type { MicPosition, Room, Speaker } from '../../rooms/types'

/**
 * The room as the room-acoustics maths reads it: its dimensions, its 3D
 * model's surfaces (with materials) and stats, the speakers and the mic
 * positions; `keepSpeaker` and `keepMic` leave out the ones not measured.
 */
export function roomForAcoustics(
  room: Room,
  keepSpeaker: (speaker: Speaker) => boolean = () => true,
  keepMic: (mic: MicPosition) => boolean = () => true,
) {
  const geometry = roomGeometry(room)
  return {
    name: room.name,
    dimensions: room.dimensions ?? null,
    geometry: geometry
      ? { surfaces: geometry.surfaces, stats: geometry.stats }
      : null,
    speakers: room.speakers.filter(keepSpeaker).map(speakerForAcoustics),
    micPositions: room.micPositions.filter(keepMic).map(micForAcoustics),
  }
}
