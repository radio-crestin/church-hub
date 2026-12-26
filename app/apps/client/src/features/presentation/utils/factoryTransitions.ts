import type { AnimationConfig, EasingType } from '../types'

/** Strong ease-out: text arrives quickly and settles softly. */
export const EASE_ENTER: EasingType = 'cubic-bezier(0.23, 1, 0.32, 1)'
/** Gentle ease-in: text leaving the screen eases away, then goes. */
export const EASE_EXIT: EasingType = 'cubic-bezier(0.32, 0, 0.67, 0)'
/** Even ease-in-out: the old slide's text eases away. */
const EASE_SLIDE_OUT: EasingType = 'cubic-bezier(0.45, 0, 0.55, 1)'
/** Slow start, soft landing: the new slide's text waits for the old to go. */
export const EASE_SLIDE_IN: EasingType = 'cubic-bezier(0.65, 0, 0.35, 1)'

function fade(duration: number, easing: EasingType): AnimationConfig {
  return { type: 'fade', duration, delay: 0, easing }
}

/**
 * The main projection's factory transitions: text fades in over 450 ms on a
 * strong ease-out and fades out over 400 ms on a gentle ease-in when the
 * presentation ends. A slide change is a dissolve: the old text eases out
 * over 300 ms while the new one starts slowly and settles over 600 ms, so the
 * two meet at under a fifth of full opacity and the lines never read jumbled.
 * Elements whose config has no transition of their own use these. Same values
 * as the server's factory design for the main projection, which also has the
 * stage and livestream ones (apps/server/src/service/presentation/default-design/factoryTransitions.ts).
 */
export const FACTORY_TRANSITIONS = {
  animationIn: fade(450, EASE_ENTER),
  animationOut: fade(400, EASE_EXIT),
  slideTransitionIn: fade(600, EASE_SLIDE_IN),
  slideTransitionOut: fade(300, EASE_SLIDE_OUT),
} as const
