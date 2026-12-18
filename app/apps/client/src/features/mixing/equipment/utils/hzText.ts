/** A frequency as people read it: "80 Hz", "1 kHz", "5.1 kHz". */
export function hzText(hz: number): string {
  if (hz < 1000) return `${Math.round(hz)} Hz`
  const k = hz / 1000
  return `${Number(k.toFixed(k >= 10 ? 0 : 1))} kHz`
}
