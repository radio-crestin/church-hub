import { useTranslation } from 'react-i18next'

import { useObsSound } from '~/features/livestream/hooks/useObsSound'
import { usePermissions } from '~/provider/permissions-provider'
import type { Mixer } from '../types'

/**
 * Who hears a mixer, in a few words: a console the hall, and the stream too
 * when OBS takes its sound straight from it; a virtual mixer the stream, once
 * OBS plays it.
 */
export function useHeardWhere() {
  const { t } = useTranslation('mixing')
  const { hasPermission } = usePermissions()
  const { data: stream } = useObsSound(hasPermission('mixing.view')).sound

  return (mixer: Pick<Mixer, 'id' | 'kind' | 'console' | 'virtual'>) => {
    const playedBy = stream?.obsConnected ? stream.source : null
    if (mixer.kind === 'virtual') {
      if (!mixer.virtual?.enabled) return t('mixers.heard.off')
      return playedBy === 'church-hub' && stream?.mixer === mixer.id
        ? t('mixers.heard.stream')
        : t('mixers.heard.notOnStream')
    }
    if (mixer.console?.kind === 'practice') return t('mixers.heard.practice')
    return playedBy === 'mixer'
      ? t('mixers.heard.both')
      : t('mixers.heard.hall')
  }
}
