import { closeSync, openSync } from 'node:fs'

import { FFT_SIZE } from './analysisConstants'
import { frameRange } from './frameRange'
import { magnitudes } from './magnitudes'
import { readFrames } from './readFrames'
import { readWavInfo } from './readWavInfo'
import { round1 } from './round1'
import { toDb } from './toDb'

/**
 * A track's short-time spectrum for a spectrogram picture: `columns` slices over the range, each with the level
 * (dBFS of a sine) in 1/6-octave bins from 20 Hz to 20 kHz.
 */
export function trackSpectrogram(
  file: string,
  fromMs: number,
  toMs: number | undefined,
  columns = 240,
): {
  frequencies: number[]
  samples: Array<{ t: number; bins: number[] }>
  durationMs: number
} {
  const info = readWavInfo(file)
  if (!info) throw new Error(`Not a WAV file this reads: ${file}`)
  const { count } = frameRange(info, fromMs, toMs)
  const durationMs = (count / info.sampleRate) * 1000
  const frequencies: number[] = []
  for (let hz = 20; hz <= 20000; hz *= 2 ** (1 / 6)) {
    frequencies.push(Math.round(hz))
  }
  const hzPerBin = info.sampleRate / FFT_SIZE
  const slices = Math.max(
    1,
    Math.min(columns, Math.floor(count / (FFT_SIZE / 4))),
  )
  const samples: Array<{ t: number; bins: number[] }> = []
  const fd = openSync(file, 'r')
  try {
    for (let c = 0; c < slices; c++) {
      const t = (c * durationMs) / slices
      const frame = readFrames(fd, info, fromMs + t, FFT_SIZE)
      const spectrum =
        frame.length === FFT_SIZE
          ? magnitudes(frame)
          : new Float64Array(FFT_SIZE / 2)
      const bins = frequencies.map((hz) => {
        const lo = Math.max(1, Math.floor(hz / 2 ** (1 / 12) / hzPerBin))
        const hi = Math.max(
          lo,
          Math.min(
            spectrum.length - 1,
            Math.ceil((hz * 2 ** (1 / 12)) / hzPerBin),
          ),
        )
        let m = 0
        for (let k = lo; k <= hi; k++) m = Math.max(m, spectrum[k] as number)
        return round1(toDb(m))
      })
      samples.push({ t: Math.round(t), bins })
    }
  } finally {
    closeSync(fd)
  }
  return { frequencies, samples, durationMs: Math.round(durationMs) }
}
