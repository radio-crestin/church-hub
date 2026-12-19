import { syncConsoleMeters } from './consoleMeters'
import { onMixingEvent } from '../mixingEvents'

/** Streams the watched meters again whenever the console connects, comes back or goes. */
export function followConnection(): void {
  onMixingEvent((event) => {
    if (event.type === 'status') void syncConsoleMeters()
  })
}
