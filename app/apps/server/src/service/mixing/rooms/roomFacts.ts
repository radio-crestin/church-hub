import type { Room } from './types'
import { getActiveConsole } from '../tools/getActiveConsole'

const m = (value: number) => `${Number(value.toFixed(2))} m`

/** The room's summary for its memory: what room_get has, in a few lines. */
export function roomFacts(room: Room): string {
  const active = getActiveConsole().console
  const size = room.geometry
    ? `${room.geometry.stats.floorAreaM2} m² floor, ${room.geometry.stats.volumeM3} m³, ceiling ${m(room.geometry.stats.minHeightM)}–${m(room.geometry.stats.maxHeightM)} (3D model)`
    : room.dimensions
      ? `${m(room.dimensions.length)} long × ${m(room.dimensions.width)} wide × ${m(room.dimensions.height)} high`
      : 'not measured yet (room_set_geometry)'
  const lines = [
    `- Name: ${room.name}`,
    `- Size: ${size}`,
    ...(room.materials ? [`- Materials: ${room.materials}`] : []),
    `- Speakers: ${room.speakers.map((s) => `${s.name} (${s.role})`).join(', ') || 'none yet'}`,
    `- Measurement-mic positions: ${room.micPositions.map((p) => p.name).join(', ') || 'none yet'}`,
    `- Pictures: ${room.pictures.length}; measurements: ${room.measurements.length} (room_get)`,
    `- Console: ${active ? `${active.name} (device memory: device_memory_get)` : 'none chosen'}`,
  ]
  return lines.join('\n')
}
