import { memoryKey, memoryRevisions } from './memoryWatch'
import type { MemoryTarget } from './types'
import { emitMixingEvent } from '../mixingEvents'

/** After a write: the app reads the memory again, and a person's change becomes news for the agents that read it. */
export function memoryChanged(target: MemoryTarget, byPerson: boolean): void {
  if (byPerson) {
    const key = memoryKey(target)
    memoryRevisions.set(key, (memoryRevisions.get(key) ?? 0) + 1)
  }
  emitMixingEvent({ type: 'memory' })
}
