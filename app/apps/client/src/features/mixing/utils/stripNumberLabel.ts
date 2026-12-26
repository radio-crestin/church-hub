import type { TFunction } from 'i18next'

import type { MixStrip } from '../types'

/** Where the strip sits on the console: "Ch 13", "Bus 2", "Main". */
export function stripNumberLabel(
  strip: Pick<MixStrip, 'kind' | 'number'>,
  t: TFunction,
): string {
  if (strip.kind === 'main') return t('mixing:strip.main')
  return t(`mixing:strip.${strip.kind}`, { number: strip.number })
}
