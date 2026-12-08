import type { AnimationConfig } from '../types'

/** A cut: the element changes at once, with no transition. */
export const NO_ANIMATION: AnimationConfig = {
  type: 'none',
  duration: 0,
  delay: 0,
  easing: 'linear',
}
