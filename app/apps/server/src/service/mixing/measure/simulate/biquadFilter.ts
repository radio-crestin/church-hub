/**
 * Filters the samples in place through a 2nd-order Butterworth high-pass or
 * low-pass at `hz` (RBJ's cookbook): a speaker's low or top end.
 */
export function biquadFilter(
  samples: Float32Array,
  kind: 'highpass' | 'lowpass',
  hz: number,
  sampleRate: number,
): void {
  const w = (2 * Math.PI * Math.min(hz, sampleRate * 0.45)) / sampleRate
  const alpha = Math.sin(w) / Math.SQRT2
  const cos = Math.cos(w)
  const a0 = 1 + alpha
  const b1 = (kind === 'highpass' ? -(1 + cos) : 1 - cos) / a0
  const b0 = Math.abs(b1) / 2
  const b2 = b0
  const a1 = (-2 * cos) / a0
  const a2 = (1 - alpha) / a0
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i] ?? 0
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
    samples[i] = y
  }
}
