import type { TFunction } from 'i18next'

import { paramLabel } from './paramLabel'

/** A parameter's name inside its device: "Threshold", "31.5 Hz" for a graphic EQ band; else as everywhere (paramLabel). */
export function deviceParamLabel(param: string, t: TFunction): string {
  const geq = /^geq\/(.+)$/.exec(param)
  if (geq?.[1]) {
    const frequency = geq[1].replace(/^(\d+)k(\d+)$/, '$1.$2k')
    return t('mixing:detail.geqBand', { frequency })
  }
  return paramLabel(param, t)
}
