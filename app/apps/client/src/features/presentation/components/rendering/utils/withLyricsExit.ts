import type {
  AnimationConfig,
  ContentTypeConfig,
  ReferenceTextConfig,
} from '../../../types'
import { FACTORY_TRANSITIONS } from '../../../utils/factoryTransitions'

type ExitKey = 'animationOut' | 'slideTransitionOut'

/**
 * A song's key ("gama"), "Amin" and title, leaving with the slide's lyrics:
 * when the song is hidden or the slide changes they play the lyrics' exit,
 * so they start and finish going in the same frames, whatever exit they were
 * saved with. A screen whose lyrics fade out in 150 ms kept the factory
 * 400 ms on its Amin, which stayed on after the lyrics had gone. How they
 * come in stays their own. Lyrics saved without an exit play the factory one
 * (AnimatedText), and so do these.
 */
export function withLyricsExit(
  element: ReferenceTextConfig | undefined,
  config: ContentTypeConfig | undefined,
): ReferenceTextConfig | undefined {
  if (!element) return undefined
  const lyrics = (
    config as
      | { mainText?: Partial<Record<ExitKey, AnimationConfig>> }
      | undefined
  )?.mainText
  return {
    ...element,
    animationOut: lyrics?.animationOut ?? FACTORY_TRANSITIONS.animationOut,
    slideTransitionOut:
      lyrics?.slideTransitionOut ?? FACTORY_TRANSITIONS.slideTransitionOut,
  }
}
