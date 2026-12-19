interface QuantityOptions {
  /** Shows "+" before a positive number ("+2 dB"). */
  signed?: boolean
  /** The most decimals shown. */
  digits?: number
}

/**
 * A number with its unit in the app's language, with a real minus sign and a
 * space that never breaks: "5 cm", "−3 dB", "+2 dB", "2,4 m"; degrees stick to
 * the number ("15°"); no unit, the number alone.
 */
export function formatQuantity(
  value: number,
  unit: string,
  language: string,
  { signed = false, digits = 1 }: QuantityOptions = {},
): string {
  const rounded = Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value
  const number = new Intl.NumberFormat(language, {
    maximumFractionDigits: digits,
    signDisplay: signed ? 'exceptZero' : 'auto',
  })
    .format(rounded)
    .replace('-', '−')
  if (unit === '') return number
  return unit === '°' ? `${number}°` : `${number}\u00a0${unit}`
}
