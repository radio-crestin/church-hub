/**
 * Rooms, as the room tools return them (server: service/mixing/rooms/types.ts).
 * A room: a physical space the church mixes in, with its shape, speakers,
 * measurement-mic positions, pictures and measurements. Coordinates are
 * metres; the origin is the front-left floor corner seen from the listening
 * position facing the front wall. x = across the width (left → right),
 * y = from the front wall toward the back, z = height above the floor.
 */

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface Point2 {
  x: number
  y: number
}

/** length = y extent (front → back), width = x extent, height = z extent. */
export interface RoomDimensions {
  length: number
  width: number
  height: number
}

export type SpeakerRole =
  | 'main-left'
  | 'main-right'
  | 'center'
  | 'sub'
  | 'surround-left'
  | 'surround-right'
  | 'monitor'
  | 'fill'
  | 'other'

/** A physical socket on the console (or stagebox) a speaker cable plugs into. */
export interface PhysicalPort {
  port: 'local' | 'aux' | 'p16' | 'main'
  number: number
  label?: string
}

/** What drives a speaker: the mix whose EQ and level tune it, and the socket it leaves from. */
export interface MixerOutputRef {
  /** The saved console's id; default: the active console. */
  deviceId?: string
  kind:
    | 'main-l'
    | 'main-r'
    | 'main-c'
    | 'main-lr'
    | 'bus'
    | 'matrix'
    | 'output'
    | 'usb-interface'
  number?: number
  physical?: PhysicalPort
}

export interface Speaker {
  id: string
  name: string
  role: SpeakerRole
  model?: string
  /** The speaker's equipment profile (its datasheet values). */
  profileId?: string
  position?: Vec3
  /** 0 = facing +y (into the room), positive = turned toward +x. */
  aimDeg?: number
  /** 0 = level, positive = tilted up. */
  tiltDeg?: number
  /** Speakers tuned together (aligned, level-matched): "mains", "stage monitors". */
  group?: string
  /** The mic position this speaker is meant for (a monitor's performer spot). */
  servesPositionId?: string
  output?: MixerOutputRef
  notes?: string
}

/** A measurement-mic position (where the measurement mic stands for a sweep). */
export interface MicPosition {
  id: string
  name: string
  position: Vec3
  primary?: boolean
  notes?: string
}

/** One flat piece of ceiling: its outline with the ceiling height at every corner. */
export interface CeilingSection {
  id: string
  name: string
  outline: Vec3[]
  material?: string
  /** The vertical face rising to this piece from a lower neighbour. */
  stepMaterial?: string
}

/** Name and material of the wall standing on floor edge i (floor[i] → floor[i+1]). */
export interface WallSpec {
  name?: string
  material?: string
}

/** A flat reflector inside the room: a desk top, a glass door, a cloud panel. */
export interface ExtraSurface {
  id: string
  name: string
  points: Vec3[]
  material?: string
}

export type SurfaceKind = 'floor' | 'wall' | 'ceiling' | 'step' | 'extra'

/** A compiled planar polygon; `normal` points into the room for boundary surfaces. */
export interface Surface {
  id: string
  name: string
  kind: SurfaceKind
  points: Vec3[]
  normal: Vec3
  areaM2: number
  material?: string
  boundary: boolean
}

export interface GeometryStats {
  volumeM3: number
  floorAreaM2: number
  surfaceAreaM2: number
  minHeightM: number
  maxHeightM: number
  bounds: { min: Vec3; max: Vec3 }
}

/** What an agent or a person describes: the floor outline, ceiling pieces and extra surfaces. */
export interface RoomGeometryInput {
  floor: Point2[]
  floorMaterial?: string
  walls?: WallSpec[]
  ceiling: CeilingSection[]
  extraSurfaces?: ExtraSurface[]
  /** How the model was made: "from photos 1-4; length taped, slope estimated". */
  source?: string
}

export interface RoomGeometry extends RoomGeometryInput {
  surfaces: Surface[]
  stats: GeometryStats
  warnings: string[]
}

export interface RoomPicture {
  id: string
  /** The stored file's name in the room's pictures folder. */
  file: string
  caption?: string
  /** ISO time. */
  addedAt: string
}

export type MeasurementKind = 'sweep' | 'level-check' | 'verification' | 'other'

export interface MeasurementLink {
  id: string
  /** ISO time. */
  date: string
  title: string
  kind: MeasurementKind
  summary?: string
  speakerIds?: string[]
  micPositionIds?: string[]
}

export interface Room {
  id: string
  name: string
  /** Bounding box; equal to the 3D model's bounds when `geometry` is set. */
  dimensions?: RoomDimensions
  geometry?: RoomGeometry
  materials?: string
  /** The measurement mic used here (an equipment profile of kind "mic"). */
  micProfileId?: string
  description?: string
  speakers: Speaker[]
  micPositions: MicPosition[]
  pictures: RoomPicture[]
  measurements: MeasurementLink[]
  /** ISO times. */
  createdAt: string
  updatedAt: string
}

export interface RoomSummary {
  id: string
  name: string
  updatedAt: string
  /** The active console's room. */
  active: boolean
  counts: {
    speakers: number
    micPositions: number
    pictures: number
    measurements: number
  }
}

/** What is selected on a room's plan: a speaker or a measurement-mic position. */
export interface RoomItem {
  kind: 'speaker' | 'mic'
  id: string
}
