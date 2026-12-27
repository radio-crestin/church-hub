const listeners = new Set<() => void>()

/**
 * Calls `listener` after each save of the HLS & S3 settings: the public
 * address may be another. Returns the function that stops it.
 */
export function onHlsConfigSaved(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function tellHlsConfigSaved(): void {
  for (const listener of listeners) listener()
}
