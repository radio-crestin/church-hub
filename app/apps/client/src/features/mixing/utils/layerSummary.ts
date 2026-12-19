import type { TFunction } from 'i18next'

import type { LayerValue } from '../types'

/** What a layer sets, counted: "3 mutes, 1 fader, 2 sends". */
export function layerSummary(values: LayerValue[], t: TFunction): string {
  const sends = values.filter((value) => value.target.kind === 'send').length
  const strips = values.filter((value) => value.target.kind !== 'send')
  const mutes = strips.filter((value) => value.param === 'on').length
  const faders = strips.length - mutes
  const parts = [
    mutes && t('mixing:mixes.summary.mutes', { count: mutes }),
    faders && t('mixing:mixes.summary.faders', { count: faders }),
    sends && t('mixing:mixes.summary.sends', { count: sends }),
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : t('mixing:mixes.summary.none')
}
