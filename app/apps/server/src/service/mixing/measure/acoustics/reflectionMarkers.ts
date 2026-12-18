import type { Prediction } from './types'
import type { RenderMarker } from '../../rooms/render/renderTypes'

/** Reflections weaker than this (dB, against the direct sound) are not worth treating: not marked. */
const MARKED_REFLECTION_DB = -12

/** The first reflection point of each speaker's (up to) two strongest predicted reflections worth treating. */
export function reflectionMarkers(prediction: Prediction): RenderMarker[] {
  return Object.values(prediction.speakers).flatMap((speaker) =>
    (speaker.reflections ?? [])
      .filter((r) => r.predictedLevelDb >= MARKED_REFLECTION_DB)
      .sort((a, b) => b.predictedLevelDb - a.predictedLevelDb)
      .slice(0, 2)
      .flatMap((r) => {
        const [point] = r.reflectionPoints
        const surface = (r.surface ?? 'reflection').split(' then ')[0]
        return point
          ? [{ label: `${speaker.name}: ${surface}`, position: point }]
          : []
      }),
  )
}
