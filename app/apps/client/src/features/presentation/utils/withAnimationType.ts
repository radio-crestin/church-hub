import { animationDurations } from './animationDurations'
import { EASE_SLIDE_IN } from './factoryTransitions'
import type { AnimationConfig, AnimationType } from '../types'

/**
 * The animation as another type. One that takes another kind of time (typing,
 * a whole text piece by piece, a plain fade) starts from its own duration;
 * back on a plain one, from the factory's for that moment.
 */
export function withAnimationType(
  animation: AnimationConfig,
  type: AnimationType,
  factory: AnimationConfig,
): AnimationConfig {
  const durations = animationDurations(type)
  if (durations === animationDurations(animation.type)) {
    return { ...animation, type }
  }
  const { duration, easing } = factory
  return {
    ...animation,
    type,
    duration: durations.default ?? duration,
    // Both slides of a scroll move as one, on one curve
    easing: type === 'scroll' ? EASE_SLIDE_IN : easing,
  }
}
