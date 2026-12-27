import { endMonitorStream } from './endMonitorStream'
import { BROADCAST_MIX } from './monitorSource'
import { monitorStreams } from './monitorStreams'
import { onMixingEvent } from '../../mixingEvents'

let watching = false

/**
 * Ends the console's streams when it is disconnected, or changed for another
 * (which disconnects it first): they carry the old one's sound. A console
 * that only stops answering keeps them: its USB may still play. Subscribed
 * once, on the first stream.
 */
export function watchConsoleChange(): void {
  if (watching) return
  watching = true
  onMixingEvent((event) => {
    if (event.type !== 'status' || event.status.state !== 'disconnected') return
    for (const mixKey of [...monitorStreams.keys()]) {
      if (mixKey === BROADCAST_MIX) continue
      endMonitorStream(mixKey, {
        code: 'consoleChanged',
        message: 'The console was changed or disconnected.',
      })
    }
  })
}
