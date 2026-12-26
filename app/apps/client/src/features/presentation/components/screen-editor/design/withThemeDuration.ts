import { ANIMATION_DEFAULTS } from './withThemeTransition'
import type { AnimationConfig, TextElementConfig } from '../../../types'
import { isTextEffect } from '../../rendering/text-effects/isTextEffect'

/**
 * An element with the theme transition's duration; how it comes and goes stays
 * its own. A text effect's duration is only for the texts that come in with
 * one: what fades beside them keeps its own pace. A text that types too.
 */
export function withThemeDuration(
  config: TextElementConfig,
  durationMs: number,
  isEffectDuration: boolean,
): TextElementConfig {
  const { animationIn, slideTransitionIn, slideTransitionOut } = config
  const timed = (current?: AnimationConfig): AnimationConfig => ({
    ...ANIMATION_DEFAULTS,
    ...current,
    duration: durationMs,
  })
  if (isTextEffect(slideTransitionIn?.type)) {
    return {
      ...config,
      animationIn: isTextEffect(animationIn?.type)
        ? timed(animationIn)
        : animationIn,
      slideTransitionIn: timed(slideTransitionIn),
    }
  }
  if (isEffectDuration) return config
  return {
    ...config,
    slideTransitionIn:
      slideTransitionIn?.type === 'typewriter'
        ? slideTransitionIn
        : timed(slideTransitionIn),
    slideTransitionOut: timed(slideTransitionOut),
  }
}
