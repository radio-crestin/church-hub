import type {
  AnimationConfig,
  AnimationType,
  TextElementConfig,
} from '../../../types'
import { FACTORY_TRANSITIONS } from '../../../utils/factoryTransitions'
import { withAnimationType } from '../../../utils/withAnimationType'
import { isTextEffect } from '../../rendering/text-effects/isTextEffect'

/** What a transition saved without one of its settings plays with. */
const DEFAULTS = { delay: 0, easing: 'ease-in-out', duration: 300 } as const

function change(
  current: AnimationConfig | undefined,
  type: AnimationType,
  durationMs: number | undefined,
  factory: AnimationConfig,
): AnimationConfig {
  const next = withAnimationType(
    { ...DEFAULTS, type: 'fade', ...current },
    type,
    factory,
  )
  return { ...next, duration: durationMs ?? next.duration }
}

/**
 * An element with the theme's transition. A text effect brings the slide's own
 * words in, from the first slide on, over the old slide fading out; what goes
 * with them (the reference, the key, the title) fades. Any other transition is
 * how a slide's texts both leave and come in. A text that types keeps typing.
 */
export function withThemeTransition(
  config: TextElementConfig,
  role: 'text' | 'accent',
  type: AnimationType,
  durationMs: number | undefined,
): TextElementConfig {
  const { animationIn, slideTransitionIn, slideTransitionOut } = config
  const types = slideTransitionIn?.type === 'typewriter'
  const factory = FACTORY_TRANSITIONS

  if (isTextEffect(type)) {
    const enters = role === 'text' && !types
    return {
      ...config,
      animationIn: enters
        ? change(animationIn, type, durationMs, factory.animationIn)
        : animationIn,
      slideTransitionIn: enters
        ? change(slideTransitionIn, type, durationMs, factory.slideTransitionIn)
        : types
          ? slideTransitionIn
          : factory.slideTransitionIn,
      slideTransitionOut: factory.slideTransitionOut,
    }
  }
  return {
    ...config,
    animationIn: isTextEffect(animationIn?.type)
      ? factory.animationIn
      : animationIn,
    slideTransitionIn: types
      ? slideTransitionIn
      : change(slideTransitionIn, type, durationMs, factory.slideTransitionIn),
    slideTransitionOut: change(
      slideTransitionOut,
      type,
      durationMs,
      factory.slideTransitionOut,
    ),
  }
}
