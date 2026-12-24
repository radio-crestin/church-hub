/** What the user types; kept while they retake the picture. */
export interface FeedbackValues {
  /** Optional description. */
  notes: string
  /** Optional reply address; empty when not given. */
  email: string
}

/** The body of `POST /api/feedback`: a message, a picture, or both. */
export interface FeedbackPayload {
  message: string
  /** The notes placed on the picture, in order (numbered 1, 2, ...). */
  pictureNotes: string[]
  /** A JPEG data URL. */
  picture?: string
  /** Without it nobody can reply. */
  email?: string
  route: string
  viewport: string
  osVersion: string
  appVersion: string
}

export interface StrokePoint {
  x: number
  y: number
}

/** A free-hand line (pen or highlighter), in canvas pixels. */
export interface Stroke {
  color: string
  width: number
  /** 1 for the pen; lower for the see-through highlighter. */
  opacity: number
  points: StrokePoint[]
}

export type ShapeType = 'rect' | 'ellipse' | 'arrow'

/** A shape dragged from one corner (or the arrow's tail) to the other. */
export interface Shape {
  shape: ShapeType
  color: string
  width: number
  from: StrokePoint
  to: StrokePoint
}

/** A text note placed on the screenshot, at canvas pixels (x, y). */
export interface ScreenshotNote {
  x: number
  y: number
  text: string
  color: string
}

/** Something the user added on the screenshot, in the order they added it. */
export type Annotation =
  | ({ kind: 'stroke' } & Stroke)
  | ({ kind: 'shape' } & Shape)
  | ({ kind: 'note' } & ScreenshotNote)

/** The markup tools of the screenshot step. */
export type AnnotationTool = 'pen' | 'highlighter' | ShapeType | 'note'
