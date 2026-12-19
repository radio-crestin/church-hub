const MINUTE = 60_000

/** Tick spacing for a span: about 4 to 8 labels across. */
const STEPS = [5, 10, 15, 30, 60, 120, 180, 360].map((m) => m * MINUTE)

/** The ruler's tick times within [from, to], on round minutes. */
export function rulerTicks(from: number, to: number): number[] {
  const span = to - from
  const step = STEPS.find((s) => span / s <= 8) ?? STEPS.at(-1)!
  const ticks: number[] = []
  for (let at = Math.ceil(from / step) * step; at <= to; at += step) {
    ticks.push(at)
  }
  return ticks
}
