import type { TFunction } from 'i18next'

import type { MixingConsole } from '../types'

/** "Practice mixer", or the console's model and name ("X32 · Main hall"), else its address. */
export function consoleTitle(mixer: MixingConsole, t: TFunction): string {
  if (mixer.kind === 'practice') return t('mixing:setup.practice.title')
  const identity = [mixer.model, mixer.name].filter(Boolean).join(' · ')
  return identity || `${mixer.host}:${mixer.port}`
}
