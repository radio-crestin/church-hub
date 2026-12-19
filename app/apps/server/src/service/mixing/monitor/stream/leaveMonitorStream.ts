import { endMonitorStream } from './endMonitorStream'
import { monitorStreams } from './monitorStreams'
import type { MonitorSink } from './types'

/** A listener left: the last one out stops the mix's encoder (still starting: it stops once started). */
export function leaveMonitorStream(sink: MonitorSink): void {
  for (const stream of monitorStreams.values()) {
    if (!stream.listeners.delete(sink)) continue
    if (stream.listeners.size === 0 && stream.audioId !== null) {
      endMonitorStream(stream.mixKey, null)
    }
    return
  }
}
