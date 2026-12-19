/** How much audio some frames are, in the person's language: "12 ms", "1.8 sec", "1,8 s". */
export function formatLostAudio(
  frames: number,
  sampleRate: number,
  locale: string,
): string {
  const seconds = frames / sampleRate
  const [value, unit] =
    seconds < 1
      ? [Math.max(1, Math.round(seconds * 1000)), 'millisecond']
      : [seconds, 'second']
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits: 1,
  }).format(value)
}
