import { closeSync, openSync } from 'node:fs'

import { FFT_SIZE, SILENT_DBFS, WINDOW_MS } from './analysisConstants'
import { magnitudes } from './magnitudes'
import { readFrames } from './readFrames'
import { readWavInfo } from './readWavInfo'
import { round1 } from './round1'
import type { Spectrum, TrackLevels } from './types'

const SPECTRUM_FRAMES = 48
const OCTAVES = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]

/** The average spectrum where the track plays: up to 48 frames of 4096 samples from windows within 20 dB of its loudest. */
export function trackSpectrum(
  file: string,
  levels: Pick<TrackLevels, 'windows'>,
  fromMs = 0,
): Spectrum | null {
  const info = readWavInfo(file)
  if (!info) return null
  const loudest = levels.windows.reduce((max, db) => Math.max(max, db), -120)
  const threshold = Math.max(loudest - 20, SILENT_DBFS + 10)
  const playing = [...levels.windows.keys()].filter(
    (i) => (levels.windows[i] as number) > threshold,
  )
  if (playing.length === 0) return null
  const picks = Math.min(SPECTRUM_FRAMES, playing.length)
  const power = new Float64Array(FFT_SIZE / 2)
  let frames = 0
  const fd = openSync(file, 'r')
  try {
    for (let k = 0; k < picks; k++) {
      const window = playing[Math.floor((k * playing.length) / picks)] as number
      const samples = readFrames(
        fd,
        info,
        fromMs + window * WINDOW_MS,
        FFT_SIZE,
      )
      if (samples.length < FFT_SIZE) continue
      const spectrum = magnitudes(samples)
      for (let b = 0; b < power.length; b++) {
        power[b] = (power[b] as number) + (spectrum[b] as number) ** 2
      }
      frames++
    }
  } finally {
    closeSync(fd)
  }
  if (!frames) return null
  const hzPerBin = info.sampleRate / FFT_SIZE
  const bandPower = OCTAVES.map((hz) => {
    let p = 0
    const lo = Math.ceil(hz / Math.SQRT2 / hzPerBin)
    const hi = Math.floor((hz * Math.SQRT2) / hzPerBin)
    for (let b = lo; b <= hi && b < power.length; b++) p += power[b] as number
    return p
  })
  const loudestBand = Math.max(...bandPower, 1e-20)
  let dominant = 1
  let weighted = 0
  let total = 0
  for (let b = 1; b < power.length; b++) {
    if (b * hzPerBin < 20) continue
    if (
      (power[b] as number) > (power[dominant] as number) ||
      dominant * hzPerBin < 20
    ) {
      dominant = b
    }
    weighted += (power[b] as number) * b * hzPerBin
    total += power[b] as number
  }
  return {
    bands: OCTAVES.map((hz, i) => ({
      hz,
      db: round1(
        10 * Math.log10(Math.max(bandPower[i] as number, 1e-20) / loudestBand),
      ),
    })),
    dominantHz: Math.round(dominant * hzPerBin),
    centroidHz: total ? Math.round(weighted / total) : 0,
  }
}
