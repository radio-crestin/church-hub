export type PolarPattern =
  | 'omni'
  | 'cardioid'
  | 'supercardioid'
  | 'hypercardioid'
  | 'wide-cardioid'
  | 'figure-8'
  | 'shotgun'

/** What a line check needs to know of a mic model. */
export interface MicProfile {
  name: string
  /** Other ways people write it: "sm58", "beta 58". */
  aliases: string[]
  micType?: 'dynamic' | 'condenser' | 'ribbon' | 'boundary'
  /** Condensers: small (pencil) or large (one inch or more) diaphragm. */
  diaphragm?: 'small' | 'large'
  /** As the datasheet words it, e.g. "supercardioid". */
  pattern?: string
  /** Its patterns, the main one first. */
  polarPatterns?: PolarPattern[]
  sensitivityDbvPerPa?: number
  /** Pads, low-cut and contour switches on the body. */
  switches?: string[]
}
