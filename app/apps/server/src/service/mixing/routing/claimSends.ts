import { routingHolders } from './routingHolders'

/** The USB sends a starting recording records, claimed in memory before its first routing write (recordingClaims). */
export function claimSends(
  consoleId: string,
  id: string,
  sends: number[],
): void {
  const holder = routingHolders.get(consoleId)
  if (holder?.kind !== 'recording' || holder.id !== id) {
    throw new Error(`Recording ${id} doesn't hold console ${consoleId}`)
  }
  holder.sends = sends
}
