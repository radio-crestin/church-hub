/** The steps a time ruler labels, in seconds. */
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200]

/** The smallest step that keeps the ruler's labels at least `minPx` apart. */
export function rulerStep(
  durationMs: number,
  widthPx: number,
  minPx = 72,
): number {
  const pxPerSecond = widthPx / Math.max(1, durationMs / 1000)
  return (
    (STEPS.find((step) => step * pxPerSecond >= minPx) ?? STEPS.at(-1)!) * 1000
  )
}
