type Waker = () => void

const wakers = new Set<Waker>()

/** Something changed locally (a message, a clear): the bridge sends it now. */
export function wakeChatCloudBridge(): void {
  for (const wake of wakers) wake()
}

/** Called on the next wake; returns the way to stop listening. */
export function onChatCloudWake(wake: Waker): () => void {
  wakers.add(wake)
  return () => wakers.delete(wake)
}
