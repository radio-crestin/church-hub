import { formatDb } from './formatDb'

/** A parameter's number with its unit: "-6.0 dB", "120 Hz", "2.5k Hz", "10 ms", "40 %". */
export function formatParamNumber(value: number, unit: string | null): string {
  if (unit === 'dB') return `${formatDb(value)} dB`
  if (unit === 'Hz') {
    return value >= 1000
      ? `${Number((value / 1000).toFixed(value >= 10000 ? 1 : 2))}k Hz`
      : `${Math.round(value)} Hz`
  }
  const shown =
    Math.abs(value) >= 100 ? Math.round(value) : Number(value.toFixed(1))
  return unit ? `${shown} ${unit}` : String(shown)
}
