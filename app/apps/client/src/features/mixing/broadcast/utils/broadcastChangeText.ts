import type { TFunction } from 'i18next'

import type { MixParamValue } from '../../types'
import { formatDb } from '../../utils/formatDb'

export interface BroadcastChangeText {
  param: string
  before: string
  after: string
}

/** Values Changes says in words, by parameter: dB, ms, a pan, a choice; a whole setup only as "earlier → new". */
function valueText(param: string, value: MixParamValue | null, t: TFunction) {
  if (value === null) return t('mixing:changes.unknown')
  if (typeof value === 'boolean') {
    return t(value ? 'mixing:changes.on' : 'mixing:changes.off')
  }
  if (param === 'follow') return t(`mixing:broadcast.strip.follow.${value}`)
  if (param === 'onAir') return t(`mixing:broadcast.onAir.${value}`)
  if (param === 'manualProfile' && value === 'auto') {
    return t('mixing:broadcast.profile.auto')
  }
  if (typeof value === 'string') return value
  if (param === 'pan') {
    const amount = Math.round(Math.abs(value) * 100)
    if (amount === 0) return t('mixing:strip.panCentre')
    return t(value < 0 ? 'mixing:strip.panLeft' : 'mixing:strip.panRight', {
      amount,
    })
  }
  if (param === 'delayMs') return `${value} ms`
  if (/^(faderDb|trimDb|send\/.+)$/.test(param)) return `${formatDb(value)} dB`
  return String(value)
}

/** The parameters whose values are a whole part of the setup (JSON): said by name only. */
const WHOLE = new Set([
  'config',
  'inserts',
  'profiles',
  'rules',
  'detect',
  'output',
])

/**
 * A broadcast mix change as Changes shows it, in the person's language: "Fader −6.0 dB → −12.0 dB", "On air
 * Console → Always on", "Output earlier → new"; an insert's parameter by its id.
 */
export function broadcastChangeText(
  param: string,
  before: MixParamValue | null,
  after: MixParamValue | null,
  t: TFunction,
): BroadcastChangeText {
  const send = /^send\/(.+)$/.exec(param)
  const effectParam = /^param\/(.+)$/.exec(param)
  const name = send
    ? t('mixing:broadcast.strip.sendTo', { name: send[1] })
    : effectParam
      ? effectParam[1]
      : t(`mixing:broadcast.changes.param.${param}`, { defaultValue: param })
  if (WHOLE.has(param)) {
    return {
      param: name,
      before: t('mixing:broadcast.changes.earlier'),
      after: t('mixing:broadcast.changes.new'),
    }
  }
  return {
    param: name,
    before: valueText(param, before, t),
    after: valueText(param, after, t),
  }
}
