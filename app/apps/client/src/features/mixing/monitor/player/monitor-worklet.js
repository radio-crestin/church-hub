// Monitor audio's playback, on the audio thread: decoded Opus frames come in through the port and play from a
// ring held `target` deep (the jitter buffer). Running dry is a dropout: it waits to refill and holds more from
// then on (20 ms more each time, up to 300 ms); 30 s without one, it holds 20 ms less again, back down to where it
// started. Far too full (a burst after a stall) skips back to the target, so the delay never creeps up. 'reset'
// empties it (the stream came back, or the device resumed it). It reports the depth, the dropouts and the peaks
// twice a second.

const REPORT_EVERY = 0.5
const GROW = 0.02
const MOST = 0.3
const SLACK = 0.04
const CALM = 30

class MonitorPlayer extends AudioWorkletProcessor {
  constructor(options) {
    super()
    const { channels, targetMs } = options.processorOptions
    this.channels = channels
    this.capacity = sampleRate * 2
    this.ring = Array.from(
      { length: channels },
      () => new Float32Array(this.capacity),
    )
    this.read = 0
    this.write = 0
    this.least = Math.round((sampleRate * targetMs) / 1000)
    this.target = this.least
    this.sinceDropout = 0
    this.playing = false
    this.dropouts = 0
    this.peak = new Float32Array(channels)
    this.clipped = false
    this.sinceReport = 0
    this.port.onmessage = (event) =>
      event.data === 'reset' ? this.reset() : this.push(event.data)
  }

  fill() {
    return this.write - this.read
  }

  reset() {
    this.read = this.write
    this.playing = false
  }

  /** 30 s without a dropout: 20 ms less held (skipped now), down to where it started. */
  shrink() {
    this.sinceDropout = 0
    if (this.target <= this.least) return
    const step = Math.round(sampleRate * GROW)
    this.target = Math.max(this.target - step, this.least)
    if (this.playing)
      this.read += Math.max(Math.min(step, this.fill() - this.target), 0)
  }

  push(channelData) {
    const frames = channelData[0]?.length ?? 0
    if (this.fill() + frames > this.capacity)
      this.read = this.write + frames - this.capacity
    for (let c = 0; c < this.channels; c++) {
      const from = channelData[Math.min(c, channelData.length - 1)]
      const ring = this.ring[c]
      for (let i = 0; i < frames; i++)
        ring[(this.write + i) % this.capacity] = from[i]
    }
    this.write += frames
    if (this.playing && this.fill() > this.target * 2 + sampleRate * SLACK)
      this.read = this.write - this.target
  }

  process(_inputs, outputs) {
    const out = outputs[0]
    const frames = out[0].length
    if (!this.playing && this.fill() >= this.target) this.playing = true
    if (this.playing && this.fill() < frames) {
      this.playing = false
      this.dropouts++
      this.sinceDropout = 0
      this.target = Math.min(
        this.target + Math.round(sampleRate * GROW),
        Math.round(sampleRate * MOST),
      )
    }
    for (let o = 0; o < out.length; o++) {
      const channel = out[o]
      const c = Math.min(o, this.channels - 1)
      if (!this.playing) {
        channel.fill(0)
        continue
      }
      const ring = this.ring[c]
      let peak = this.peak[c]
      for (let i = 0; i < frames; i++) {
        const sample = ring[(this.read + i) % this.capacity]
        channel[i] = sample
        const size = Math.abs(sample)
        if (size > peak) peak = size
        if (size >= 1) this.clipped = true
      }
      this.peak[c] = peak
    }
    if (this.playing) {
      this.read += frames
      this.sinceDropout += frames
      if (this.sinceDropout >= sampleRate * CALM) this.shrink()
    }
    this.sinceReport += frames
    if (this.sinceReport >= sampleRate * REPORT_EVERY) {
      this.port.postMessage({
        bufferMs: Math.round((Math.max(this.fill(), 0) / sampleRate) * 1000),
        dropouts: this.dropouts,
        peakDb: Array.from(this.peak, (p) =>
          p > 0 ? Math.max(20 * Math.log10(p), -90) : -90,
        ),
        clipped: this.clipped,
      })
      this.peak.fill(0)
      this.clipped = false
      this.sinceReport = 0
    }
    return true
  }
}

registerProcessor('monitor-player', MonitorPlayer)
