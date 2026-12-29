import type { TFunction } from 'i18next'

import { consoleParamLabel } from './consoleParamLabel'
import { geqBandName } from './geqBandName'

const SECTIONS = ['gate', 'dyn', 'preamp', 'insert', 'delay'] as const

/**
 * A parameter's name as the operator reads it: "Fader", "EQ band 2 gain",
 * "Gate threshold", "Effect parameter 3", "Mute group 1" (a console-wide
 * one, named by its address); the console's own path for one without a
 * name yet.
 */
export function paramLabel(param: string, t: TFunction): string {
  if (param.startsWith('/')) return consoleParamLabel(param, t)
  if (param.startsWith('geq/')) {
    return t('mixing:param.geqBand', { band: geqBandName(param) })
  }
  // An effect slot's own `insert` (where it is inserted), not the strip's insert section.
  if (param === 'insert') return t('mixing:param.fxInsert')
  // How much of an effect is mixed in (a WING's slot).
  if (param === 'mix') return t('mixing:param.fxMix')
  // `peq`: the EQ a WING puts before the sends.
  const band = /^(p?eq)\/(\d)\/(type|f|g|q)$/.exec(param)
  if (band) {
    return t(
      band[1] === 'peq'
        ? 'mixing:param.eqBandBeforeSends'
        : 'mixing:param.eqBand',
      { band: band[2], what: t(`mixing:param.band.${band[3]}`) },
    )
  }
  const model = /^(gate|eq|dyn)\/par\/(\d+)$/.exec(param)
  if (model) {
    return t('mixing:param.modelPar', {
      device: t(`mixing:detail.device.${model[1]}`),
      number: Number(model[2]),
    })
  }
  const fxPar = /^par\/(\d+)$/.exec(param)
  if (fxPar) return t('mixing:param.fxPar', { number: Number(fxPar[1]) })
  const [section, ...rest] = param.split('/')
  if (SECTIONS.includes(section as (typeof SECTIONS)[number])) {
    const key = `mixing:param.${section}.${rest.join('.')}`
    return t(key, { defaultValue: param })
  }
  return t(`mixing:param.${param.replaceAll('/', '.')}`, {
    defaultValue: param,
  })
}
