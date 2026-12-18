/** "48 Hz", "2.5 kHz", "20k" (short, for axis labels). */
export function formatHz(freqHz: number, short = false): string {
  if (freqHz >= 1000) {
    const k = Number((freqHz / 1000).toFixed(freqHz >= 10000 ? 0 : 1))
    return short ? `${k}k` : `${k} kHz`
  }
  const hz = Math.round(freqHz)
  return short ? String(hz) : `${hz} Hz`
}
