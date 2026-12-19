import type { TFunction } from 'i18next'

import type { ChannelPlan } from '../types'

/** "Low cut 100 Hz · GATE · Compressor 3:1", the starting processing in a few words. */
export function channelProcessing(channel: ChannelPlan, t: TFunction): string {
  return [
    channel.hpf.on
      ? t('mixing:consoleSetup.processingShort.lowCut', { hz: channel.hpf.hz })
      : null,
    channel.gate ? channel.gate.mode : null,
    channel.comp
      ? t('mixing:consoleSetup.processingShort.comp', {
          ratio: Number.parseFloat(channel.comp.ratio),
        })
      : null,
  ]
    .filter(Boolean)
    .join(' · ')
}
