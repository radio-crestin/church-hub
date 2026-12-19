import { formatDb } from './formatDb'

/** As many decimals as the number's size calls for: 1500, 48.5, 2.25, 0.48, 0.05. */
function shownNumber(value: number): number {
  const size = Math.abs(value)
  if (size >= 100) return Math.round(value)
  if (size >= 10) return Number(value.toFixed(1))
  return Number(value.toFixed(2))
}

/** A parameter's number with its unit: "-6.0 dB", "120 Hz", "0.48 Hz", "2.5k Hz", "10 ms", "2.23 s", "40 %". */
export function formatParamNumber(value: number, unit: string | null): string {
  if (unit === 'dB') return `${formatDb(value)} dB`
  if (unit === 'Hz' && Math.abs(value) >= 1000) {
    return `${Number((value / 1000).toFixed(value >= 10000 ? 1 : 2))}k Hz`
  }
  if (unit === 'ms' && Math.abs(value) >= 1000) {
    return `${shownNumber(value / 1000)} s`
  }
  const shown = shownNumber(value)
  return unit ? `${shown} ${unit}` : String(shown)
}
