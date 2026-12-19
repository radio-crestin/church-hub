import type { TFunction } from 'i18next'

import { numberedLabel } from './numberedLabel'
import type { RingOutView } from './types'
import type { MixState } from '../../types'

/** Which mic into which mix, by the console's names: "Ch 13 · Lead Vox → Bus 1 · Mon Vox". */
export function routeLabel(
  run: Pick<RingOutView, 'micChannel' | 'into'>,
  mix: MixState | undefined,
  t: TFunction,
): string {
  const { micChannel, into } = run
  const mic = mix?.channels.find((strip) => strip.number === micChannel)
  const bus =
    into.kind === 'bus'
      ? mix?.buses.find((strip) => strip.number === into.number)
      : undefined
  return t('mixing:rooms.ringout.route', {
    mic: numberedLabel('channel', micChannel, mic?.name, t),
    into:
      into.kind === 'main'
        ? mix?.main.name || t('mixing:strip.main')
        : numberedLabel('bus', into.number, bus?.name, t),
  })
}
