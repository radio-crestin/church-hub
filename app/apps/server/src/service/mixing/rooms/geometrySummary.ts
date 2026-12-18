import type { Room } from './types'

/** The model for tool results: its surfaces without their corner lists. */
export function geometrySummary(room: Room) {
  const g = room.geometry
  if (!g) return { geometry: null, dimensions: room.dimensions ?? null }
  return {
    stats: g.stats,
    warnings: g.warnings,
    surfaces: g.surfaces.map(
      ({ id, name, kind, areaM2, normal, material }) => ({
        id,
        name,
        kind,
        areaM2,
        normal,
        material,
      }),
    ),
    dimensions: room.dimensions,
  }
}
