/**
 * A value typed into a control, its units understood: "-6", "-6 dB", "120hz",
 * "2k", "2.5 kHz", "30ms", "1.2s", "-inf". Null when it isn't a number.
 */
export function parseTypedValue(
  text: string,
  unit: string | null,
): number | null {
  const typed = text.trim().toLowerCase().replace(',', '.').replace(/\s+/g, '')
  if (/^-?(inf|∞|-∞|oo)$/.test(typed)) return unit === 'dB' ? -90 : null
  const match = /^([+-]?\d*\.?\d+)(k)?(hz|db|ms|s|%)?$/.exec(typed)
  if (!match?.[1]) return null
  let value = Number(match[1])
  if (match[2]) value *= 1000
  if (match[3] === 's' && unit === 'ms') value *= 1000
  return Number.isFinite(value) ? value : null
}
