import { emitMixingEvent } from '../../mixingEvents'

/** The virtual mixer's mix as the server last knew it to run: on which cards, or why it stopped. */
export interface BroadcastRun {
  running: boolean
  /** Someone switched it on, and its sound cards are being opened. */
  starting: boolean
  /** The card that paces it (mixCards' master). */
  deviceId: string | null
  /** The card the console's inputs come on; null: it runs without a console. */
  consoleDeviceId: string | null
  /** Why it stopped by itself (`streamLost`, `mixFailed`, `processExited`), or why it couldn't start. */
  problem: string | null
}

const STOPPED: BroadcastRun = {
  running: false,
  starting: false,
  deviceId: null,
  consoleDeviceId: null,
  problem: null,
}

let run = STOPPED

/** Monitor audio hears the mix only while it runs, on pages that don't follow the rest of it. */
function setRun(next: BroadcastRun): void {
  run = next
  emitMixingEvent({ type: 'monitor' })
}

export const broadcastRun = (): BroadcastRun => run

export function broadcastRuns(
  on: Pick<BroadcastRun, 'deviceId' | 'consoleDeviceId'>,
): void {
  setRun({ ...on, running: true, starting: false, problem: null })
}

export function broadcastStarting(starting: boolean): void {
  run = { ...run, starting }
}

/** `problem`: why, when nobody asked for it. */
export function broadcastStopped(problem: string | null): void {
  setRun({ ...STOPPED, problem })
}
