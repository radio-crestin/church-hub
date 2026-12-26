import type { TFunction } from 'i18next'

import type { ObsSound } from '~/features/livestream/hooks/useObsSound'
import type { Mixer } from '../../mixers/types'
import { mixerName } from '../../mixers/virtual/utils/mixerName'

/** What OBS plays instead of the virtual mixer whose desk this is. */
export function obsPlaysText(
  { source, mixer, obsConnected, playsOwn, own }: ObsSound,
  mixers: Mixer[],
  t: TFunction,
): string {
  const say = (key: string, params?: Record<string, string>) =>
    t(`mixing:virtual.obs.${key}`, params)
  if (!obsConnected) return say('notConnected')
  const other = mixers.find(({ id }) => id === mixer)
  if (other) return say('playsOther', { name: mixerName(other, t) })
  if (source === 'mixer') return say('playsConsole')
  return say(playsOwn || own?.length ? 'playsOwn' : 'playsNone')
}
