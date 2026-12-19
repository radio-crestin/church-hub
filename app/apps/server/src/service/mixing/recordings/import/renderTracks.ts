import { rmSync } from 'node:fs'

import type { AudioReader } from './AudioReader'
import { openRenderSource } from './openRenderSource'
import type { RenderClip, RenderTrack } from './types'
import { WavWriter24 } from './WavWriter24'
import { mixingLogger } from '../../logger'

// Writes imported tracks as Church Hub's own: one mono 24-bit WAV per track at the recording's rate, from time 0,
// each clip placed where the session plays it and silence in between. All tracks render together a block at a
// time, so a 32-channel file is read once, not once per track.

const BLOCK_FRAMES = 48_000

/** The files the clips read, opened once each (per speed), and the last block read from each. */
class Sources {
  private readers = new Map<string, Promise<AudioReader>>()
  private last = new Map<
    string,
    { start: number; count: number; data: Float32Array[] }
  >()

  constructor(
    private tempDir: string,
    private sampleRate: number,
    private signal?: AbortSignal,
  ) {}

  reader(clip: RenderClip): Promise<AudioReader> {
    const key = `${clip.file}\n${clip.rate}`
    let reader = this.readers.get(key)
    if (!reader) {
      reader = openRenderSource(clip.file, {
        tempDir: this.tempDir,
        sampleRate: this.sampleRate,
        rate: clip.rate,
        signal: this.signal,
      })
      this.readers.set(key, reader)
    }
    return reader
  }

  /** Frames of a clip's file; tracks reading the same frames (stereo sides, a multichannel file) share one read. */
  async read(
    clip: RenderClip,
    start: number,
    count: number,
  ): Promise<{ reader: AudioReader; data: Float32Array[] }> {
    const reader = await this.reader(clip)
    const key = `${clip.file}\n${clip.rate}`
    const cached = this.last.get(key)
    if (cached && cached.start === start && cached.count === count) {
      return { reader, data: cached.data }
    }
    const data = reader.read(start, count)
    this.last.set(key, { start, count, data })
    return { reader, data }
  }

  async close(): Promise<void> {
    const opened = await Promise.allSettled(this.readers.values())
    for (const result of opened) {
      if (result.status === 'fulfilled') result.value.close()
    }
  }
}

function envelope(clip: RenderClip, t: number): number {
  let g = clip.gain
  if (clip.fadeIn > 0 && t < clip.fadeIn) g *= t / clip.fadeIn
  const left = clip.length - t
  if (clip.fadeOut > 0 && left < clip.fadeOut)
    g *= Math.max(0, left / clip.fadeOut)
  return g
}

/** Adds a clip's part of this block to `out`. Sources are at the recording's rate and the clip's speed. */
async function addClip(
  sources: Sources,
  clip: RenderClip,
  out: Float32Array,
  blockStart: number,
  sampleRate: number,
): Promise<void> {
  const clipFirst = Math.ceil(clip.start * sampleRate - 1e-9)
  const clipEnd = Math.ceil((clip.start + clip.length) * sampleRate - 1e-9)
  const from = Math.max(blockStart, clipFirst)
  const to = Math.min(blockStart + out.length, clipEnd)
  if (to <= from) return
  // In the source, file second x is at x / rate.
  const first = Math.round(
    (clip.offset / clip.rate + from / sampleRate - clip.start) * sampleRate,
  )
  const { reader, data } = await sources.read(clip, first, to - from)
  const src = data[
    clip.channel < reader.channels ? clip.channel : 0
  ] as Float32Array
  for (let n = from; n < to; n++) {
    out[n - blockStart] =
      (out[n - blockStart] as number) +
      (src[n - from] as number) * envelope(clip, n / sampleRate - clip.start)
  }
}

/**
 * Renders every track to its file, `durationSec` long. `onProgress` gets 0..1 between blocks; the event loop gets a
 * turn there too, so the server keeps answering while a long session imports. `signal` stops it between blocks, and
 * stops FFmpeg decoding a file.
 */
export async function renderTracks(
  tracks: RenderTrack[],
  options: {
    sampleRate: number
    durationSec: number
    tempDir: string
    onProgress?: (done: number) => void
    signal?: AbortSignal
  },
): Promise<void> {
  const { sampleRate } = options
  const total = Math.ceil(options.durationSec * sampleRate)
  const sources = new Sources(options.tempDir, sampleRate, options.signal)
  const writers = tracks.map((t) => new WavWriter24(t.out, sampleRate))
  try {
    for (let blockStart = 0; blockStart < total; blockStart += BLOCK_FRAMES) {
      options.signal?.throwIfAborted()
      const count = Math.min(BLOCK_FRAMES, total - blockStart)
      for (const [i, track] of tracks.entries()) {
        const out = new Float32Array(count)
        for (const clip of track.clips) {
          await addClip(sources, clip, out, blockStart, sampleRate)
        }
        writers[i]?.write(out)
      }
      options.onProgress?.((blockStart + count) / total)
      await new Promise((resolve) => setImmediate(resolve))
    }
  } finally {
    for (const w of writers) w.close()
    await sources.close()
    rmSync(options.tempDir, { recursive: true, force: true })
    mixingLogger.debug('Import: tracks rendered', {
      tracks: tracks.length,
      total,
    })
  }
}
