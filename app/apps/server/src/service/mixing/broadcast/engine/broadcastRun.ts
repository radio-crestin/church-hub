/** The broadcast mix as the server last knew it to run: on which card, or why it stopped. */
export interface BroadcastRun {
  running: boolean
  deviceId: string | null
  /** Why it stopped by itself (`streamLost`, `mixFailed`, `processExited`), or why it couldn't start. */
  problem: string | null
}

let run: BroadcastRun = { running: false, deviceId: null, problem: null }

export const broadcastRun = (): BroadcastRun => run

export function setBroadcastRun(next: BroadcastRun): void {
  run = next
}
