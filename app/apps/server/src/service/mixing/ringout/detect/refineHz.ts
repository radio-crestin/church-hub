/** Parabolic interpolation over log frequency: where between bins a peak at bin `i` really sits. */
export function refineHz(hz: number[], db: number[], i: number): number {
  const [a, b, c] = [db[i - 1], db[i], db[i + 1]] as number[]
  const here = hz[i] as number
  const denominator = (a as number) - 2 * (b as number) + (c as number)
  if (denominator === 0) return here
  const offset = Math.max(
    -0.5,
    Math.min(0.5, (0.5 * ((a as number) - (c as number))) / denominator),
  )
  const step =
    offset >= 0
      ? Math.log((hz[i + 1] as number) / here)
      : Math.log(here / (hz[i - 1] as number))
  return here * Math.exp(offset * step)
}
