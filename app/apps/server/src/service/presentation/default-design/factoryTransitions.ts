import type { ScreenType } from '../types'

/** Strong ease-out: text arrives quickly and settles softly. */
const EASE_ENTER = 'cubic-bezier(0.23, 1, 0.32, 1)'
/** Gentle ease-in: text leaving the screen eases away, then goes. */
const EASE_EXIT = 'cubic-bezier(0.32, 0, 0.67, 0)'
/** Even ease-in-out: the old slide's text eases away. */
const EASE_SLIDE_OUT = 'cubic-bezier(0.45, 0, 0.55, 1)'
/** Slow start, soft landing: the new slide's text waits for the old to go. */
const EASE_SLIDE_IN = 'cubic-bezier(0.65, 0, 0.35, 1)'

function fade(duration: number, easing: string) {
  return { type: 'fade', duration, delay: 0, easing }
}

function cut() {
  return { type: 'none', duration: 0, delay: 0, easing: 'ease-in-out' }
}

/** How a screen's text shows, hides and changes from slide to slide. */
function transitions(
  show: number,
  hide: number,
  slideIn: number,
  slideOut: number,
) {
  return {
    animationIn: fade(show, EASE_ENTER),
    animationOut: fade(hide, EASE_EXIT),
    // A slide change is a dissolve: the old text eases out while the new one
    // starts slowly and settles, twice as long. The two meet at under a fifth
    // of full opacity, so the lines never read jumbled, and the screen is
    // never blank between slides.
    slideTransitionIn: fade(slideIn, EASE_SLIDE_IN),
    slideTransitionOut: fade(slideOut, EASE_SLIDE_OUT),
  }
}

/**
 * The factory transitions of each screen type, the same for every text
 * element on it (T-158, made calmer in #271, a smooth dissolve since #348):
 * - main projection and kiosk: a 450 ms fade in on a strong ease-out,
 *   400 ms out on a gentle ease-in when the presentation ends; a slide
 *   change eases the old text out over 300 ms and the new one in over 600 ms;
 * - stage display: cuts, so the singers read the next line the moment it is
 *   sent;
 * - livestream overlay: tighter, as a broadcast lower third should be (350 ms
 *   in, 300 ms out, slide changes 500 / 250 ms).
 *
 * The client falls back to the main projection's values
 * (presentation/utils/factoryTransitions.ts).
 */
export function factoryTransitions(screenType: ScreenType) {
  switch (screenType) {
    case 'stage':
      return {
        animationIn: cut(),
        animationOut: cut(),
        slideTransitionIn: cut(),
        slideTransitionOut: cut(),
      }
    case 'livestream':
      return transitions(350, 300, 500, 250)
    default:
      return transitions(450, 400, 600, 300)
  }
}
