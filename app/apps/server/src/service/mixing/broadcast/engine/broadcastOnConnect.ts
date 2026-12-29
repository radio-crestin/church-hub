import { broadcastRun } from './broadcastRun'
import { endBroadcastRecovery, recoverBroadcast } from './recoverBroadcast'
import { startBroadcast } from './startBroadcast'
import { stopBroadcast } from './stopBroadcast'
import { syncBroadcast } from './syncBroadcast'
import { mixingLogger } from '../../logger'
import { onMixingEvent } from '../../mixingEvents'
import { getSavedConsole } from '../../savedConsole'
import { hasOwnInput } from '../cards/hasOwnInput'
import { takesConsole } from '../cards/takesConsole'
import { sendConsoleStates, stopConsoleFollow } from '../follow/consoleFollow'
import { readBroadcast } from '../store/readBroadcast'

/** At start-up the console gets this long to connect before a mix with inputs of its own goes on without it. */
const CONSOLE_WAIT_MS = 8_000

const warn = (message: string) => (error: unknown) =>
  mixingLogger.warn(`Broadcast mix: ${message}`, { error: String(error) })

function startEnabled(): void {
  endBroadcastRecovery()
  startBroadcast().catch((error) => {
    warn('it did not start')(error)
    recoverBroadcast()
  })
}

/** The console came back while the mix ran: what it has open is read again; one that ran without it takes its card. */
function consoleBack(): void {
  const { config } = readBroadcast()
  if (!takesConsole(config)) return
  if (broadcastRun().consoleDeviceId === null) {
    syncBroadcast(config).catch((error) => {
      warn("it did not take the console's card")(error)
      recoverBroadcast()
    })
    return
  }
  stopConsoleFollow()
  sendConsoleStates({ force: true }).catch(
    warn('the console could not be read'),
  )
}

/**
 * An enabled mix that reads from the console starts as the console connects
 * (at start-up too) and stops when it is disconnected; one with inputs of
 * this computer's own starts with the app and runs with or without it. A
 * console that drops for a moment keeps it running, on what it last knew.
 */
export function broadcastOnConnect(): void {
  onMixingEvent((event) => {
    if (event.type !== 'status') return
    if (event.status.state === 'connected') {
      if (broadcastRun().running) consoleBack()
      else if (readBroadcast().live.enabled) startEnabled()
    } else if (
      event.status.state === 'disconnected' &&
      !hasOwnInput(readBroadcast().config)
    ) {
      endBroadcastRecovery()
      stopBroadcast().catch(warn('it did not stop with the console'))
    }
  })
  const { config, live } = readBroadcast()
  if (!live.enabled || !hasOwnInput(config)) return
  const waits = takesConsole(config) && getSavedConsole() !== null
  setTimeout(
    () => {
      if (!broadcastRun().running && readBroadcast().live.enabled) {
        startEnabled()
      }
    },
    waits ? CONSOLE_WAIT_MS : 0,
  )
}
