import type { TFunction } from 'i18next'

import type { MixState, MixStrip, MixTarget } from '../types'

function stripName(
  strips: MixStrip[] | undefined,
  kind: 'channel' | 'bus',
  number: number,
  t: TFunction,
): string {
  const strip = strips?.find((candidate) => candidate.number === number)
  return strip?.name || t(`mixing:strip.${kind}`, { number })
}

/** What a mix value sets, by the console's names: "Lead Vox", "Main", "Lead Vox → Mon Vox". */
export function targetLabel(
  target: MixTarget,
  mix: MixState | undefined,
  t: TFunction,
): string {
  switch (target.kind) {
    case 'main':
      return mix?.main.name || t('mixing:strip.main')
    case 'send':
      return t('mixing:changes.send', {
        channel: stripName(mix?.channels, 'channel', target.channel, t),
        bus: stripName(mix?.buses, 'bus', target.bus, t),
      })
    case 'channel':
      return stripName(mix?.channels, 'channel', target.number, t)
    case 'bus':
      return stripName(mix?.buses, 'bus', target.number, t)
    case 'console':
      return t('mixing:strip.console')
  }
}
