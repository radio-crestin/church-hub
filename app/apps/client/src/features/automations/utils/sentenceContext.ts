import type { TFunction } from 'i18next'

import type { MixState } from '~/features/mixing/types'

/** What a sentence is written with. */
export interface SentenceContext {
  t: TFunction
  language: string
  /** The mixer it is about, for its channels' names; undefined: another one, or none connected. */
  mix: MixState | undefined
  /** A scene's name in Church Hub, by its name in OBS. */
  sceneName: (name: string) => string
}
