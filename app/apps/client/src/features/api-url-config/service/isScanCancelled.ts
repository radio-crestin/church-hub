/** Whether a scan ended because cancelPairingScan stopped it (the plugin rejects with "cancelled"). */
export function isScanCancelled(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /cancel/i.test(message)
}
