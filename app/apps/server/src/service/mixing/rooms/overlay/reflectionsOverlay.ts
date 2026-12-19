import { reflectionColor } from './overlayScales'
import type { OverlayAcoustics, RoomOverlay } from './overlayTypes'
import type { Room, Speaker } from '../types'

/**
 * A speaker's predicted early reflections to the mic position it serves: the
 * one asked for, else the first speaker with any. Paths coloured by order,
 * first-order solid, later ones dashed.
 */
export function reflectionsOverlay(
  room: Room,
  acoustics: OverlayAcoustics,
  wanted: Speaker | undefined,
): RoomOverlay | undefined {
  const speaker =
    wanted ??
    room.speakers.find((s) => acoustics.speakers[s.id]?.reflections?.length)
  const prediction = speaker && acoustics.speakers[speaker.id]
  const target = room.micPositions.find(
    (m) => m.id === prediction?.targetMicPositionId,
  )
  if (!speaker?.position || !prediction || !target) return undefined
  const paths = prediction.reflections ?? []
  const orders = [...new Set(paths.map((p) => p.order))].sort((a, b) => a - b)
  return {
    legend: {
      title: `Early reflections: ${speaker.name} to ${target.name}`,
      keys: orders.map((order) => ({
        label: `${ordinal(order)} order`,
        color: reflectionColor(order),
        dashed: order > 1,
      })),
    },
    reflections: { from: speaker.position, to: target.position, paths },
    facts: {
      speaker: speaker.name,
      speakerId: speaker.id,
      to: target.name,
      paths: paths.map((p) => ({
        order: p.order,
        levelDb: p.predictedLevelDb,
        surface: p.surface,
      })),
      legend:
        'lines from the speaker to the mic position by way of each reflection point (dots); colour by order (red 1st, violet 2nd, cyan 3rd), first order solid, later orders dashed',
    },
  }
}

const ordinal = (n: number) =>
  n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`
