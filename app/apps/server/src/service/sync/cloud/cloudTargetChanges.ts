type Listener = () => void

const listeners = new Set<Listener>()

/**
 * Calls `listener` whenever what this server follows in the cloud may have
 * changed: the church, its server token, or cloud sync turned on or off.
 * Returns its removal.
 */
export function onCloudTargetChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The cloud identity or the sync settings that pick it just changed. */
export function noteCloudTargetChange(): void {
  for (const listener of [...listeners]) listener()
}
