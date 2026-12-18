import { closeSync, openSync, readSync } from 'node:fs'

import { ACTIVE_DBFS, WINDOW_MS } from './analysisConstants'
import { frameRange } from './frameRange'
import { percentile99 } from './percentile99'
import { readWavInfo } from './readWavInfo'
import { round1 } from './round1'
import { sampleDecoder } from './sampleDecoder'
import { toDb } from './toDb'
import type { TrackLevels } from './types'

const FULL_SCALE = 0.9999
const CHUNK_FRAMES = 65536

/** A track's levels between `fromMs` and `toMs`, every sample read in chunks (an hour doesn't fill memory); null when it isn't a WAV. */
export function trackLevels(
  file: string,
  fromMs = 0,
  toMs?: number,
): TrackLevels | null {
  const info = readWavInfo(file)
  if (!info) return null
  const decode = sampleDecoder(info)
  const frame = (info.bitDepth / 8) * info.channels
  const { first, count } = frameRange(info, fromMs, toMs)
  const perWindow = Math.max(
    1,
    Math.round((info.sampleRate * WINDOW_MS) / 1000),
  )
  const windows = new Float32Array(Math.ceil(count / perWindow))
  const peaks = new Float32Array(windows.length)
  let peak = 0
  let sumSquares = 0
  let sum = 0
  let clipped = 0
  let firstClip = -1
  let windowSquares = 0
  let windowFill = 0
  let windowIndex = 0
  let windowPeak = 0
  const buf = Buffer.alloc(CHUNK_FRAMES * frame)
  const fd = openSync(file, 'r')
  try {
    for (let done = 0; done < count; done += CHUNK_FRAMES) {
      const n = Math.min(CHUNK_FRAMES, count - done)
      readSync(fd, buf, 0, n * frame, info.dataOffset + (first + done) * frame)
      for (let i = 0; i < n; i++) {
        const s = decode(buf, i * frame)
        const a = Math.abs(s)
        if (a > peak) peak = a
        if (a > windowPeak) windowPeak = a
        if (a >= FULL_SCALE) {
          clipped++
          if (firstClip < 0) firstClip = done + i
        }
        sum += s
        const sq = s * s
        sumSquares += sq
        windowSquares += sq
        if (++windowFill === perWindow) {
          peaks[windowIndex] = toDb(windowPeak)
          windows[windowIndex++] = toDb(Math.sqrt(windowSquares / perWindow))
          windowSquares = 0
          windowPeak = 0
          windowFill = 0
        }
      }
    }
  } finally {
    closeSync(fd)
  }
  if (windowFill) {
    peaks[windowIndex] = toDb(windowPeak)
    windows[windowIndex++] = toDb(Math.sqrt(windowSquares / windowFill))
  }
  const rms = count ? Math.sqrt(sumSquares / count) : 0
  const sorted = Float32Array.from(windows).sort()
  let loudest = 0
  windows.forEach((db, i) => {
    if (db > (windows[loudest] as number)) loudest = i
  })
  return {
    peakDbfs: round1(toDb(peak)),
    rmsDbfs: round1(toDb(rms)),
    crestDb: rms ? round1(toDb(peak) - toDb(rms)) : 0,
    clippedSamples: clipped,
    firstClipMs:
      firstClip < 0
        ? null
        : Math.round(fromMs + (firstClip / info.sampleRate) * 1000),
    dcOffset: count ? Math.round((sum / count) * 10000) / 10000 : 0,
    noiseFloorDbfs: round1(
      sorted.length
        ? (sorted[Math.floor(sorted.length * 0.1)] as number)
        : -120,
    ),
    activePercent: sorted.length
      ? Math.round(
          (windows.filter((db) => db > ACTIVE_DBFS).length / windows.length) *
            100,
        )
      : 0,
    loudestAtMs: Math.round(fromMs + loudest * WINDOW_MS),
    p99Dbfs: percentile99(peaks),
    windows,
    peaks,
  }
}
