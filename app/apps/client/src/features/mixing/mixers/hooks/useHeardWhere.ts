import { useTranslation } from 'react-i18next'

import { useStreamSource } from './useStreamSource'
import type { Mixer } from '../types'

/**
 * Who hears a mixer, in a few words: a console the hall, and the stream too
 * when OBS takes its sound straight from it; a virtual mixer the stream, once
 * OBS plays it.
 */
export function useHeardWhere() {
  const { t } = useTranslation('mixing')
  const stream = useStreamSource()

  return (mixer: Pick<Mixer, 'id' | 'kind' | 'console' | 'virtual'>) => {
    if (mixer.kind === 'virtual') {
      if (!mixer.virtual?.enabled) return t('mixers.heard.off')
      return stream !== 'console' && stream?.mixerId === mixer.id
        ? t('mixers.heard.stream')
        : t('mixers.heard.notOnStream')
    }
    if (mixer.console?.kind === 'practice') return t('mixers.heard.practice')
    return stream === 'console'
      ? t('mixers.heard.both')
      : t('mixers.heard.hall')
  }
}
