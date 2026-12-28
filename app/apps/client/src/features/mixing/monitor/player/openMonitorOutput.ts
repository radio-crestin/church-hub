import { openPageOutput } from './openPageOutput'
import { openWorkletOutput } from './openWorkletOutput'
import type { MonitorOutput, MonitorOutputOptions } from './types'

/** The best way this page can play: the audio thread, or its own where the browser gives a page no AudioWorklet. */
export async function openMonitorOutput(
  options: MonitorOutputOptions,
): Promise<MonitorOutput> {
  return 'audioWorklet' in options.context
    ? openWorkletOutput(options)
    : openPageOutput(options)
}
