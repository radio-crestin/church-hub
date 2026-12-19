import type { TFunction } from 'i18next'

/** A pan as the console writes it: "L40", "C", "R25". */
export function panText(value: number, t: TFunction): string {
  const amount = Math.round(Math.abs(value))
  if (amount === 0) return t('mixing:strip.panCentre')
  return value < 0
    ? t('mixing:strip.panLeft', { amount })
    : t('mixing:strip.panRight', { amount })
}
