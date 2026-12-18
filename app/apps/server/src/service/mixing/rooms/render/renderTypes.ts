import type { MicPosition, RoomGeometry, Speaker, Vec3 } from '../types'

/** A labelled point an agent asks to see, e.g. a reflection point to treat. */
export interface RenderMarker {
  label: string
  position: Vec3
}

/** What a room picture shows. */
export interface Scene {
  geometry: RoomGeometry
  speakers: Speaker[]
  micPositions: MicPosition[]
  markers: RenderMarker[]
}

/** A panel of the picture, in pixels. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** A room point on the picture, and how far it is from the viewer. */
export type Project = (p: Vec3) => { x: number; y: number; depth: number }
