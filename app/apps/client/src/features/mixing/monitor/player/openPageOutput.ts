import { JitterBuffer } from './JitterBuffer'
import type { MonitorOutput, MonitorOutputOptions } from './types'

/** Samples the node asks for at a time: 43 ms at 48 kHz, enough to ride out a page's usual work. */
const BLOCK = 2048
/** A block, over the 60 ms that Wi-Fi's bursts take. */
const START_TARGET_MS = 60 + 45

/**
 * Plays from the page's own thread, where browsers give no AudioWorklet:
 * any page that isn't secure, such as Church Hub opened from another device
 * by the computer's address (`http://192.168.…`). A ScriptProcessorNode is
 * deprecated, yet it is the only node such a page can fill, and every
 * browser has it. A little more delay than the worklet's.
 */
export function openPageOutput({
  context,
  channels,
  destination,
  onReport,
}: MonitorOutputOptions): MonitorOutput {
  const buffer = new JitterBuffer({
    channels,
    sampleRate: context.sampleRate,
    targetMs: START_TARGET_MS,
  })
  const node = context.createScriptProcessor(BLOCK, 0, 2)
  node.onaudioprocess = ({ outputBuffer }) => {
    const report = buffer.pull([
      outputBuffer.getChannelData(0),
      outputBuffer.getChannelData(1),
    ])
    if (report) onReport(report)
  }
  node.connect(destination)
  return {
    push: (channelData) => buffer.push(channelData),
    reset: () => buffer.reset(),
    close: () => {
      node.onaudioprocess = null
      node.disconnect()
    },
    delayMs: (BLOCK / context.sampleRate) * 1000,
  }
}
