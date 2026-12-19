/** One held request for offers: `rung` resolves true when an offer came. */
export interface Waiting {
  /** True once an offer reached the room; false after the hold, or stop(). */
  rung: Promise<boolean>
  /** Ends the hold (the host went away, or the offers were taken). */
  stop(): void
}

/**
 * Wakes a host's held request for offers (GET /signal/:secret/offers?wait=)
 * as soon as a phone leaves one in its room, on whichever replica it waits.
 * Only the Node runtime has one: on the Worker the host keeps polling.
 */
export interface OfferBell {
  /**
   * Holds for `ms` or until `ring(secret)`; null when this process already
   * holds too many requests (that host polls instead).
   */
  wait(secret: string, ms: number): Waiting | null
  ring(secret: string): Promise<void>
}

/** Requests held at most per process, and per room (a host holds one). */
export const MAX_WAITING = 10_000
export const MAX_WAITING_PER_ROOM = 4

/**
 * The bell in this process's memory: `ring` reaches the requests held here
 * only (one replica); `wake` is what a bell across replicas calls.
 */
export function createMemoryOfferBell(): OfferBell & { wake(secret: string): void } {
  const rooms = new Map<string, Set<(rung: boolean) => void>>()
  let waiting = 0

  const wake = (secret: string) => {
    for (const end of [...(rooms.get(secret) ?? [])]) end(true)
  }

  return {
    wait(secret, ms) {
      const room = rooms.get(secret) ?? new Set()
      if (waiting >= MAX_WAITING || room.size >= MAX_WAITING_PER_ROOM) return null
      rooms.set(secret, room)
      waiting++
      let end: (rung: boolean) => void = () => {}
      const rung = new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => end(false), ms)
        end = (value) => {
          if (!room.delete(end)) return
          clearTimeout(timer)
          waiting--
          if (room.size === 0 && rooms.get(secret) === room) rooms.delete(secret)
          resolve(value)
        }
        room.add(end)
      })
      return { rung, stop: () => end(false) }
    },
    async ring(secret) {
      wake(secret)
    },
    wake,
  }
}
