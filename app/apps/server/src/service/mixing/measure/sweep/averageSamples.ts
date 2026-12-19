/** The takes averaged sample by sample, over the shortest: sweeps recorded from their start, so in step. */
export function averageSamples(takes: Float32Array[]): Float32Array {
  const length = Math.min(...takes.map((t) => t.length))
  const sum = new Float64Array(length)
  for (const take of takes) {
    for (let i = 0; i < length; i++) sum[i] = (sum[i] ?? 0) + (take[i] ?? 0)
  }
  return Float32Array.from(sum, (v) => v / takes.length)
}
