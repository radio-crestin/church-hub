import type { MixParamValue, MixTarget } from '../types'
import type { ValueScale } from '../utils/valueScale'

/** A knob as a picture draws it: its name, value, where it was, and how it turns. */
export interface KnobPicture {
  name: string
  value: number
  before?: number
  scale: ValueScale
  unit: string | null
}

/** Which of the mixer's controls a parameter is drawn on. */
export type PictureSection =
  | 'eq'
  | 'dynamics'
  | 'gate'
  | 'geq'
  | 'strip'
  | 'knob'

/** A value a picture draws: what it was and what it is (a proposal's before: the console's value now). */
export interface PictureValue {
  param: string
  before?: MixParamValue
  after: MixParamValue
}

/** A control to draw for a change, a difference or a proposal: one block's section, with every value of it that changed. */
export interface PictureSpec {
  target: MixTarget
  section: PictureSection
  values: PictureValue[]
}
