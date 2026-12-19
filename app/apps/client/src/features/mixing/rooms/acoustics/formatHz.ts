/** "48 Hz", "2.5 kHz" ("2,5 kHz" in Romanian), "20k" (short, for axis labels). */
export function formatHz(
  freqHz: number,
  language: string,
  short = false,
): string {
  if (freqHz >= 1000) {
    const k = new Intl.NumberFormat(language, {
      maximumFractionDigits: freqHz >= 10000 ? 0 : 1,
    }).format(freqHz / 1000)
    return short ? `${k}k` : `${k} kHz`
  }
  const hz = Math.round(freqHz)
  return short ? String(hz) : `${hz} Hz`
}
