/** The virtual mixer's mix as the server last knew it to run: on which cards, or why it stopped. */
export interface BroadcastRun {
  running: boolean
  /** The card that paces it (mixCards' master). */
  deviceId: string | null
  /** The card the console's inputs come on; null: it runs without a console. */
  consoleDeviceId: string | null
  /** Why it stopped by itself (`streamLost`, `mixFailed`, `processExited`), or why it couldn't start. */
  problem: string | null
}

const STOPPED: BroadcastRun = {
  running: false,
  deviceId: null,
  consoleDeviceId: null,
  problem: null,
}

let run = STOPPED

export const broadcastRun = (): BroadcastRun => run

export function broadcastRuns(
  on: Pick<BroadcastRun, 'deviceId' | 'consoleDeviceId'>,
): void {
  run = { ...on, running: true, problem: null }
}

/** `problem`: why, when nobody asked for it. */
export function broadcastStopped(problem: string | null): void {
  run = { ...STOPPED, problem }
}
