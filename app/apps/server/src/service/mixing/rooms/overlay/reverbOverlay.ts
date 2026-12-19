import { ABSORPTION_SCALE, OCTAVE_BANDS_HZ } from './overlayScales'
import type { OverlayAcoustics, RoomOverlay } from './overlayTypes'
import { rampColor } from './rampColor'
import { INK } from '../render/renderColors'
import type { Room } from '../types'

/**
 * The room's reverberation at one octave band: each surface tinted by its
 * absorption, and around each speaker a ring at its critical distance (where
 * its direct sound falls to the room's reverberant level), when ray traced;
 * the rings dark, to read over any tint.
 */
export function reverbOverlay(
  room: Room,
  acoustics: OverlayAcoustics,
  band: number,
): RoomOverlay {
  const hz = acoustics.view.bands[band] ?? OCTAVE_BANDS_HZ[band]
  const rings = room.speakers.flatMap((s) => {
    const radiusM = acoustics.view.speakers[s.id]?.criticalDistanceM
    if (!s.position || radiusM === undefined) return []
    return [
      {
        center: s.position,
        radiusM,
        label: `${s.name} ${radiusM.toFixed(2)} m`,
        color: INK,
      },
    ]
  })
  return {
    legend: {
      title: `Absorption coefficient at ${hz} Hz`,
      scale: ABSORPTION_SCALE,
    },
    surfaceTint: Object.fromEntries(
      acoustics.view.surfaces.map((s) => [
        s.id,
        rampColor(ABSORPTION_SCALE.stops, s.absorption[band] ?? 0),
      ]),
    ),
    rings,
    facts: {
      bandHz: hz,
      legend: `surfaces tinted by their absorption coefficient at ${hz} Hz: red 0.02 (reflective), amber 0.15, green 0.4, teal 0.8 or more (absorbent); dashed rings on the floor = each speaker's critical distance`,
      criticalDistances: rings.length
        ? rings.map((r) => r.label)
        : 'none: needs a placed speaker serving a mic position and the ray tracer (room_acoustics_map view.traced)',
    },
  }
}
