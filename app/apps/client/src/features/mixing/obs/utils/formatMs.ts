/** A delay in ms, signed: "+120 ms", "−40 ms", "0 ms". */
export function formatMs(ms: number): string {
  const rounded = Math.round(ms)
  if (rounded === 0) return '0 ms'
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)} ms`
}
