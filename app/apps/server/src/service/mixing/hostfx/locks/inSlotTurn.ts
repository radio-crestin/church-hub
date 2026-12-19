import { keyedQueue } from './keyedQueue'

const queue = keyedQueue()

/**
 * Runs `step` once the slot's earlier steps are done: chain edits, a plug-in's
 * saved state, a recall, the slot's own routing. Each reads the slot when its
 * turn comes, so none loses another's effect or state. Taken inside a routing
 * turn (never the other way round), never inside another slot turn.
 */
export function inSlotTurn<T>(
  consoleId: string,
  slotId: string,
  step: () => Promise<T>,
): Promise<T> {
  return queue(`${consoleId}\u0000${slotId}`, step)
}
