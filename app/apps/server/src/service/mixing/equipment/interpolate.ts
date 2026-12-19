/** Linear interpolation of fp over increasing xp at x, held flat beyond the ends (numpy's interp). */
export function interpolate(x: number, xp: number[], fp: number[]): number {
  const i = xp.findIndex((at) => at >= x)
  if (i === 0) return fp[0] ?? 0
  if (i === -1) return fp[fp.length - 1] ?? 0
  const x0 = xp[i - 1] ?? 0
  const x1 = xp[i] ?? 0
  const y0 = fp[i - 1] ?? 0
  const y1 = fp[i] ?? 0
  return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
}
