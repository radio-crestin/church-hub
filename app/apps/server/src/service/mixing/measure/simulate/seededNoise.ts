/** A string's own number: the same speaker and mic always get the same room. */
export function seedOf(text: string): number {
  let hash = 0
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return hash % 100_000
}

/** `length` samples of white Gaussian noise of RMS 1, the same for the same seed (mulberry32, Box-Muller). */
export function seededNoise(seed: number, length: number): Float32Array {
  let state = seed >>> 0
  const uniform = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
  const out = new Float32Array(length)
  for (let i = 0; i < length; i += 2) {
    const r = Math.sqrt(-2 * Math.log(1 - uniform()))
    const a = 2 * Math.PI * uniform()
    out[i] = r * Math.cos(a)
    if (i + 1 < length) out[i + 1] = r * Math.sin(a)
  }
  return out
}
