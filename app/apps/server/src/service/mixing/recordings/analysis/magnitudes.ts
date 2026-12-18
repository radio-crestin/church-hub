interface Tables {
  hann: Float64Array
  hannSum: number
  cos: Float64Array
  sin: Float64Array
}

/** The Hann window and the FFT's twiddle factors per frame size, computed once. */
const tableCache = new Map<number, Tables>()

function tables(n: number): Tables {
  let t = tableCache.get(n)
  if (!t) {
    const hann = new Float64Array(n)
    let hannSum = 0
    for (let i = 0; i < n; i++) {
      hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))
      hannSum += hann[i] as number
    }
    const cos = new Float64Array(n / 2)
    const sin = new Float64Array(n / 2)
    for (let k = 0; k < n / 2; k++) {
      cos[k] = Math.cos((-2 * Math.PI * k) / n)
      sin[k] = Math.sin((-2 * Math.PI * k) / n)
    }
    t = { hann, hannSum, cos, sin }
    tableCache.set(n, t)
  }
  return t
}

/** In-place radix-2 FFT. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length
  const { cos, sin } = tables(n)
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      const r = re[i] as number
      re[i] = re[j] as number
      re[j] = r
      const m = im[i] as number
      im[i] = im[j] as number
      im[j] = m
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const step = n / size
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k++) {
        const wr = cos[k * step] as number
        const wi = sin[k * step] as number
        const a = start + k
        const b = a + size / 2
        const tr = (re[b] as number) * wr - (im[b] as number) * wi
        const ti = (re[b] as number) * wi + (im[b] as number) * wr
        re[b] = (re[a] as number) - tr
        im[b] = (im[a] as number) - ti
        re[a] = (re[a] as number) + tr
        im[a] = (im[a] as number) + ti
      }
    }
  }
}

/** Magnitude spectrum of a Hann-windowed frame (a power of two long), scaled so a full-scale sine reads 1. */
export function magnitudes(samples: Float32Array): Float64Array {
  const n = samples.length
  const { hann, hannSum } = tables(n)
  const re = new Float64Array(n)
  const im = new Float64Array(n)
  for (let i = 0; i < n; i++)
    re[i] = (samples[i] as number) * (hann[i] as number)
  fft(re, im)
  const out = new Float64Array(n / 2)
  for (let k = 0; k < n / 2; k++) {
    out[k] = (2 * Math.hypot(re[k] as number, im[k] as number)) / hannSum
  }
  return out
}
