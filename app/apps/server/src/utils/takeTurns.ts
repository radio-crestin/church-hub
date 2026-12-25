/** The longest a request's own work holds the server before others get in. */
const TURN_MS = 15

export interface Turns {
  /** Lets whatever waits run first, once this work had its turn. */
  give: () => Promise<void>
  /** Whether the turn is over: asked in a long loop, before `give`. */
  over: () => boolean
}

/**
 * For work that can't leave the server's only thread (it reads what is in
 * memory here): done in short turns, a slide asked for meanwhile goes in
 * between.
 */
export function takeTurns(): Turns {
  let began = performance.now()
  const over = () => performance.now() - began >= TURN_MS
  return {
    over,
    async give() {
      if (!over()) return
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
      began = performance.now()
    },
  }
}
