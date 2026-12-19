import type { Vec3 } from '../types'

/** The acoustic views room_screenshot can draw over the room. */
export const OVERLAYS = ['none', 'reflections', 'bass', 'reverb'] as const
export type OverlayKind = (typeof OVERLAYS)[number]

/** A bass map: a mode's pressure (its index), or the predicted spread over the floor. */
export type BassMap = number | 'spread'

/** A predicted early reflection: its order (1 = one bounce), level, surfaces and where it bounces. */
export interface OverlayReflection {
  order: number
  predictedLevelDb: number
  surface: string | null
  reflectionPoints: Vec3[]
}

/** The parts of the predicted acoustics (room_acoustics_map) the overlays read. */
export interface OverlayAcoustics {
  speakers: Record<
    string,
    | { targetMicPositionId: string | null; reflections?: OverlayReflection[] }
    | undefined
  >
  predictedPositions: Record<
    string,
    | { best?: Vec3 | Vec3[]; currentSpreadDb?: number; bestSpreadDb?: number }
    | null
    | undefined
  >
  view: {
    bands: number[]
    surfaces: { id: string; absorption: number[] }[]
    field: {
      z: number
      step: number
      points: [number, number][]
      modes: { freqHz: number; label?: string; pressure: number[] }[]
      bassSpreadDb: number[] | null
    }
    speakers: Record<string, { criticalDistanceM: number } | undefined>
    traced: boolean
  }
}

/** A heat scale: colour stops over values, with what its ends mean. */
export interface HeatScale {
  stops: [number, string][]
  unit: string
  low: string
  high: string
  /** What the middle of the scale means, when it means something (a node). */
  mid?: string
}

/** What the picture's legend shows: a heat scale or a key of line styles. */
export interface OverlayLegend {
  title: string
  scale?: HeatScale
  keys?: { label: string; color: string; dashed: boolean }[]
}

/** What the 3D view draws over the room for an acoustic view, and its legend. */
export interface RoomOverlay {
  legend: OverlayLegend
  reflections?: { from: Vec3; to: Vec3; paths: OverlayReflection[] }
  /** A floor sheet at height z: one cell of `step` metres per point, in its colour. */
  field?: {
    points: [number, number][]
    step: number
    z: number
    colors: string[]
  }
  /** Surface id → colour. */
  surfaceTint?: Record<string, string>
  rings?: { center: Vec3; radiusM: number; label: string; color: string }[]
  suggestions?: { position: Vec3; label: string }[]
  /** What the overlay shows, for the tool's text. */
  facts: Record<string, unknown>
}
