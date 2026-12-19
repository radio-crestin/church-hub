import type { TFunction } from 'i18next'

import type { HostFxRequest } from '../types'

/** Where a send comes back, in the console's words: "Ch 31–32", "Aux return", "FX return 2". */
export function returnText(request: HostFxRequest, t: TFunction): string {
  const to = request.returnTo
  if (to === 'aux') return t('hostFx.route.aux')
  if (typeof to === 'object')
    return t('hostFx.route.fxReturn', { n: to.number })
  if (to === undefined) return t('hostFx.route.anyReturn')
  return request.stereo
    ? t('hostFx.route.channels', { from: to, to: to + 1 })
    : t('hostFx.route.channel', { n: to })
}
