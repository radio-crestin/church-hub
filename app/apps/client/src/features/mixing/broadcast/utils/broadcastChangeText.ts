import type { TFunction } from 'i18next'

import { broadcastParamName } from './broadcastParamName'
import type { MixParamValue } from '../../types'
import { formatDb } from '../../utils/formatDb'

export interface BroadcastChangeText {
  param: string
  /** Empty: what happened to it, not a value it had ("Mixer added"). */
  before: string
  after: string
}

/** Values Changes says in words, by parameter: dB, ms, a pan, a choice; a whole setup only as "earlier → new". */
function valueText(param: string, value: MixParamValue | null, t: TFunction) {
  if (param.startsWith('card/')) {
    return value
      ? (JSON.parse(String(value)) as { name: string }).name
      : t('mixing:broadcast.changes.cardAuto')
  }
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
export const WHOLE_PARAMS: ReadonlySet<string> = new Set([
  'saved',
  'config',
  'channels',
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
  const name = broadcastParamName(param, t)
  if (WHOLE_PARAMS.has(param)) {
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
