import type { TFunction } from 'i18next'

const SECTIONS = ['gate', 'dyn', 'preamp', 'insert', 'delay'] as const

/**
 * A parameter's name as the operator reads it: "Fader", "EQ band 2 gain",
 * "Gate threshold", "Effect parameter 3"; the console's own path for one
 * without a name yet.
 */
export function paramLabel(param: string, t: TFunction): string {
  const band = /^eq\/(\d)\/(type|f|g|q)$/.exec(param)
  if (band) {
    return t('mixing:param.eqBand', {
      band: band[1],
      what: t(`mixing:param.band.${band[2]}`),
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
