/** Ms as frames at `sampleRate`. */
export function framesOf(ms: number, sampleRate: number): number {
  return Math.max(0, Math.round((ms / 1000) * sampleRate))
}
