import { broadcastRun } from './broadcastRun'
import { endBroadcastRecovery, recoverBroadcast } from './recoverBroadcast'
import { startBroadcast } from './startBroadcast'
import { stopBroadcast } from './stopBroadcast'
import { mixingLogger } from '../../logger'
import { onMixingEvent } from '../../mixingEvents'
import { sendConsoleStates, stopConsoleFollow } from '../follow/consoleFollow'
import { readBroadcast } from '../store/readBroadcast'

function startEnabled(): void {
  endBroadcastRecovery()
  startBroadcast().catch((error) => {
    mixingLogger.warn('Broadcast mix: it did not start with the console', {
      error: String(error),
    })
    recoverBroadcast()
  })
}

/** The console came back while the mix ran: what it has open is read again. */
function followAgain(): void {
  stopConsoleFollow()
  sendConsoleStates({ force: true }).catch((error) =>
    mixingLogger.warn('Broadcast mix: the console could not be read', {
      error: String(error),
    }),
  )
}

/**
 * The broadcast mix runs with the console: an enabled one starts as the console connects (at start-up too) and
 * stops when it is disconnected. A console that drops for a moment keeps it running, on what it last knew.
 */
export function broadcastOnConnect(): void {
  onMixingEvent((event) => {
    if (event.type !== 'status') return
    if (event.status.state === 'connected') {
      if (broadcastRun().running) followAgain()
      else if (readBroadcast().live.enabled) startEnabled()
    } else if (event.status.state === 'disconnected') {
      endBroadcastRecovery()
      stopBroadcast().catch((error) =>
        mixingLogger.warn('Broadcast mix: it did not stop with the console', {
          error: String(error),
        }),
      )
    }
  })
}
