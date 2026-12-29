import type { JitterReport } from './types'

const REPORT_EVERY = 0.5
const GROW = 0.02
const MOST = 0.3
const SLACK = 0.04
const CALM = 30

export interface JitterBufferOptions {
  channels: number
  sampleRate: number
  /** How much it holds to begin with. */
  targetMs: number
}

/**
 * Monitor audio's jitter buffer, whatever thread plays it: decoded Opus
 * frames go in with `push` and come out of a ring held `target` deep.
 * Running dry is a dropout: it waits to refill and holds more from then on
 * (20 ms more each time, up to 300 ms); 30 s without one, it holds 20 ms
 * less again, back down to where it started. Far too full (a burst after a
 * stall) skips back to the target, so the delay never creeps up. `reset`
 * empties it (the stream came back, or the device resumed it). It reports
 * the depth, the dropouts and the peaks twice a second.
 */
export class JitterBuffer {
  private readonly channels: number
  private readonly sampleRate: number
  private readonly capacity: number
  private readonly ring: Float32Array[]
  private readonly least: number
  private read = 0
  private write = 0
  private target: number
  private sinceDropout = 0
  private playing = false
  private dropouts = 0
  private readonly peak: Float32Array
  private clipped = false
  private sinceReport = 0

  constructor({ channels, sampleRate, targetMs }: JitterBufferOptions) {
    this.channels = channels
    this.sampleRate = sampleRate
    this.capacity = sampleRate * 2
    this.ring = Array.from(
      { length: channels },
      () => new Float32Array(this.capacity),
    )
    this.least = Math.round((sampleRate * targetMs) / 1000)
    this.target = this.least
    this.peak = new Float32Array(channels)
  }

  push(channelData: Float32Array[]): void {
    const frames = channelData[0]?.length ?? 0
    if (this.fill() + frames > this.capacity)
      this.read = this.write + frames - this.capacity
    for (let c = 0; c < this.channels; c++) {
      const from = channelData[
        Math.min(c, channelData.length - 1)
      ] as Float32Array
      const ring = this.ring[c] as Float32Array
      for (let i = 0; i < frames; i++)
        ring[(this.write + i) % this.capacity] = from[i] as number
    }
    this.write += frames
    if (this.playing && this.fill() > this.target * 2 + this.sampleRate * SLACK)
      this.read = this.write - this.target
  }

  reset(): void {
    this.read = this.write
    this.playing = false
  }

  /** Fills `out` with what plays next (silence while it refills); a report, when one is due. */
  pull(out: Float32Array[]): JitterReport | null {
    const frames = out[0]?.length ?? 0
    if (!this.playing && this.fill() >= Math.max(this.target, frames))
      this.playing = true
    if (this.playing && this.fill() < frames) this.ranDry()
    out.forEach((channel, o) => {
      if (this.playing) this.playInto(channel, Math.min(o, this.channels - 1))
      else channel.fill(0)
    })
    if (this.playing) {
      this.read += frames
      this.sinceDropout += frames
      if (this.sinceDropout >= this.sampleRate * CALM) this.shrink()
    }
    this.sinceReport += frames
    return this.sinceReport >= this.sampleRate * REPORT_EVERY
      ? this.report()
      : null
  }

  private fill(): number {
    return this.write - this.read
  }

  private ranDry(): void {
    this.playing = false
    this.dropouts++
    this.sinceDropout = 0
    this.target = Math.min(
      this.target + Math.round(this.sampleRate * GROW),
      Math.max(Math.round(this.sampleRate * MOST), this.least),
    )
  }

  /** 30 s without a dropout: 20 ms less held (skipped now), down to where it started. */
  private shrink(): void {
    this.sinceDropout = 0
    if (this.target <= this.least) return
    const step = Math.round(this.sampleRate * GROW)
    this.target = Math.max(this.target - step, this.least)
    if (this.playing)
      this.read += Math.max(Math.min(step, this.fill() - this.target), 0)
  }

  private playInto(channel: Float32Array, c: number): void {
    const ring = this.ring[c] as Float32Array
    let peak = this.peak[c] as number
    for (let i = 0; i < channel.length; i++) {
      const sample = ring[(this.read + i) % this.capacity] as number
      channel[i] = sample
      const size = Math.abs(sample)
      if (size > peak) peak = size
      if (size >= 1) this.clipped = true
    }
    this.peak[c] = peak
  }

  private report(): JitterReport {
    const report = {
      bufferMs: Math.round((Math.max(this.fill(), 0) / this.sampleRate) * 1000),
      dropouts: this.dropouts,
      peakDb: Array.from(this.peak, (p) =>
        p > 0 ? Math.max(20 * Math.log10(p), -90) : -90,
      ),
      clipped: this.clipped,
    }
    this.peak.fill(0)
    this.clipped = false
    this.sinceReport = 0
    return report
  }
}
