import { TYPEWRITER_DURATION } from './typewriterDuration'
import { isTextEffect } from '../components/rendering/text-effects/isTextEffect'
import type { AnimationType } from '../types'

/** What the duration's slider offers, and where a newly chosen animation starts. */
export interface AnimationDurations {
  /** null: the replaced animation's own factory duration */
  default: number | null
  min: number
  max: number
  step: number
}

const PLAIN: AnimationDurations = { default: null, min: 0, max: 1000, step: 50 }

/** A whole text, piece by piece, or a whole slide moving up. */
const WHOLE_TEXT: AnimationDurations = {
  default: 900,
  min: 400,
  max: 2000,
  step: 50,
}

/** How long an animation may take: typing takes seconds, a fade a fraction of one. */
export function animationDurations(type: AnimationType): AnimationDurations {
  if (type === 'typewriter') return TYPEWRITER_DURATION
  if (type === 'scroll' || isTextEffect(type)) return WHOLE_TEXT
  return PLAIN
}
