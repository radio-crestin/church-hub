type Listener = () => void

/** Who listens for each church's writes, in this process. */
const listeners = new Map<string, Set<Listener>>()

/**
 * Calls `listener` each time this process saves the church's state
 * (writeChurch): what follows the state hears of a change at once, without
 * asking the bucket again and again. Returns its removal.
 */
export function onChurchWritten(churchId: string, listener: Listener): () => void {
  const own = listeners.get(churchId) ?? new Set<Listener>()
  listeners.set(churchId, own)
  own.add(listener)
  return () => {
    own.delete(listener)
    if (own.size === 0 && listeners.get(churchId) === own) listeners.delete(churchId)
  }
}

/** The church's state was just saved: tells its listeners. */
export function noteChurchWritten(churchId: string): void {
  for (const listener of [...(listeners.get(churchId) ?? [])]) listener()
}
