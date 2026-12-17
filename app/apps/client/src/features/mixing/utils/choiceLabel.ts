import type { TFunction } from 'i18next'

/** A choice of an enum parameter as read: "4:1", "Low shelf", "12 dB/oct"; the console's own word when it has no name. */
export function choiceLabel(
  param: string,
  value: string,
  t: TFunction,
): string {
  if (param === 'dyn/ratio') return `${Number(value)}:1`
  if (param === 'preamp/hpslope') return t('mixing:detail.slope', { value })
  if (param === 'eq/mode') {
    return t(`mixing:detail.eqMode.${value}`, { defaultValue: value })
  }
  if (!/^[A-Za-z]+\d?$/.test(value)) return value
  return t(`mixing:detail.choice.${value}`, { defaultValue: value })
}
