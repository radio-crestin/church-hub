/**
 * Whether the tab running this page's server stopped answering (a phone
 * put it to sleep in the background): the page says so (ServerTabAsleep)
 * until it answers again, or this tab takes the server over.
 */
let asleep = false
const listeners = new Set<() => void>()

export const isServerTabAsleep = () => asleep

export function setServerTabAsleep(value: boolean): void {
  if (asleep === value) return
  asleep = value
  for (const listener of listeners) listener()
}

export function subscribeServerTabAsleep(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
