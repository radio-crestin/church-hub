import type {
  AnimationConfig,
  ContentTypeConfig,
  ReferenceTextConfig,
} from '../../../types'
import { FACTORY_TRANSITIONS } from '../../../utils/factoryTransitions'

type TransitionKey =
  | 'animationIn'
  | 'animationOut'
  | 'slideTransitionIn'
  | 'slideTransitionOut'

type Transitions = Partial<Record<TransitionKey, AnimationConfig>>

/**
 * A song's key ("gama"), "Amin" and title with the transitions of the
 * slide's lyrics: they come, change and go with the lyrics, in the same
 * frames, whatever transitions they were saved with. A screen whose lyrics
 * fade out in 150 ms kept the factory 400 ms on its Amin, which stayed on
 * after the lyrics had gone. Lyrics saved without a transition play the
 * factory one (AnimatedText), and so do these.
 */
export function withLyricsTransitions(
  element: ReferenceTextConfig | undefined,
  config: ContentTypeConfig | undefined,
): ReferenceTextConfig | undefined {
  if (!element) return undefined
  const lyrics = (config as { mainText?: Transitions } | undefined)?.mainText
  return {
    ...element,
    animationIn: lyrics?.animationIn ?? FACTORY_TRANSITIONS.animationIn,
    animationOut: lyrics?.animationOut ?? FACTORY_TRANSITIONS.animationOut,
    slideTransitionIn:
      lyrics?.slideTransitionIn ?? FACTORY_TRANSITIONS.slideTransitionIn,
    slideTransitionOut:
      lyrics?.slideTransitionOut ?? FACTORY_TRANSITIONS.slideTransitionOut,
  }
}
