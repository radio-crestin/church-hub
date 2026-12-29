import type { TFunction } from 'i18next'

import type { MixState, MixStrip, MixTarget } from '../types'

function stripName(
  strips: MixStrip[] | undefined,
  kind: Exclude<MixStrip['kind'], 'main'>,
  number: number,
  t: TFunction,
): string {
  const strip = strips?.find(
    (candidate) => candidate.kind === kind && candidate.number === number,
  )
  return strip?.name || t(`mixing:strip.${kind}`, { number })
}

function stripsOf(mix: MixState | undefined, kind: MixStrip['kind']) {
  if (!mix) return undefined
  return [
    ...mix.channels,
    ...mix.returns,
    ...mix.buses,
    ...mix.fxSends,
    ...mix.matrices,
    ...mix.extraMains,
    ...mix.dcas,
  ].filter((strip) => strip.kind === kind)
}

/** How the log names the ready-made virtual mixer until someone renames it, now and up to v0.1.119. */
const READY_MADE = /^(Virtual mixer|Broadcast mix|Broadcast)(?= · |$)/

/** What a mix value sets, by the console's names: "Lead Vox", "Main", "Lead Vox → Mon Vox", "Effect 1"; a Host FX slot or effect, or a virtual mixer's, by its own ("Vox Chain · Vocal Plate", "Virtual mixer · Kick"). */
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
    case 'fx':
      return t('mixing:strip.fx', { number: target.number })
    case 'headamp':
      return t('mixing:strip.headamp', { number: target.number })
    case 'console':
      return t('mixing:strip.console')
    case 'broadcast':
      return target.mixer
        ? target.label
        : target.label.replace(READY_MADE, t('mixing:mixers.virtual'))
    case 'mixer':
    case 'hostfx':
      return target.label
    default:
      return stripName(
        stripsOf(mix, target.kind),
        target.kind,
        target.number,
        t,
      )
  }
}
