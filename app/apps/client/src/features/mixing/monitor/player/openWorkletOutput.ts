// Built as a file of its own (never inlined as a data: URL, which the desktop app's CSP refuses for scripts).
import workletUrl from './monitorWorklet.ts?worker&url'
import type { JitterReport, MonitorOutput, MonitorOutputOptions } from './types'

/** Wi-Fi's usual bursts; the buffer grows after a dropout. */
const START_TARGET_MS = 60

/** Plays on the audio thread, where a busy page can't interrupt it. Secure pages only (https, localhost, the apps). */
export async function openWorkletOutput({
  context,
  channels,
  destination,
  onReport,
}: MonitorOutputOptions): Promise<MonitorOutput> {
  // The context loads a module once, however often it is asked.
  await context.audioWorklet.addModule(workletUrl)
  const node = new AudioWorkletNode(context, 'monitor-player', {
    outputChannelCount: [2],
    processorOptions: { channels, targetMs: START_TARGET_MS },
  })
  node.port.onmessage = ({ data }: MessageEvent<JitterReport>) => onReport(data)
  node.connect(destination)
  return {
    // Moved, not copied, to the audio thread.
    push: (channelData) =>
      node.port.postMessage(channelData, [
        ...new Set(channelData.map((channel) => channel.buffer)),
      ]),
    reset: () => node.port.postMessage('reset'),
    close: () => {
      node.port.onmessage = null
      node.disconnect()
    },
    delayMs: 0,
  }
}
