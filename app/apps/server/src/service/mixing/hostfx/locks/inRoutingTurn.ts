import { keyedQueue } from './keyedQueue'

const queue = keyedQueue()

/**
 * Runs `step` once the console's earlier routing steps are done: a Host FX
 * slot applied, removed or pinged, a monitor applied or released. Each plans
 * on the console and checks the other holders' claims inside its turn, so two
 * at once never take the same USB send. The outermost lock: a slot turn or a
 * console turn may be taken inside it, never it inside them.
 */
export function inRoutingTurn<T>(
  consoleId: string,
  step: () => Promise<T>,
): Promise<T> {
  return queue(consoleId, step)
}
