import { keyedQueue } from '../../hostfx/locks/keyedQueue'

const queue = keyedQueue()

/**
 * Runs `step` once the broadcast mix's earlier writes are done: each reads the saved mix when its turn comes, so two
 * writes never both read it, await the engine, and save over each other. A change made out of what the mix holds (its
 * list of channels with one more) is read and made in one turn (applyBroadcastNow). Not re-entrant.
 */
export function inBroadcastTurn<T>(step: () => Promise<T>): Promise<T> {
  return queue('broadcast', step)
}
