import { JitterBuffer } from './JitterBuffer'

/** What an AudioWorkletGlobalScope has beyond a page (TypeScript's DOM library leaves it out). */
declare const sampleRate: number
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}
declare function registerProcessor(
  name: string,
  processor: new (options: {
    processorOptions: { channels: number; targetMs: number }
  }) => AudioWorkletProcessor,
): void

/** The jitter buffer on the audio thread: frames and 'reset' come in through the port, reports go out. */
class MonitorProcessor extends AudioWorkletProcessor {
  private readonly buffer: JitterBuffer

  constructor({
    processorOptions,
  }: {
    processorOptions: { channels: number; targetMs: number }
  }) {
    super()
    this.buffer = new JitterBuffer({ ...processorOptions, sampleRate })
    this.port.onmessage = ({ data }: MessageEvent<'reset' | Float32Array[]>) =>
      data === 'reset' ? this.buffer.reset() : this.buffer.push(data)
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const report = this.buffer.pull(outputs[0] as Float32Array[])
    if (report) this.port.postMessage(report)
    return true
  }
}

registerProcessor('monitor-player', MonitorProcessor)
