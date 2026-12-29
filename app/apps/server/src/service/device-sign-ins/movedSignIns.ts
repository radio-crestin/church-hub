import { randomBytes } from 'node:crypto'

/** A page moves its sign-in in a second or two; past this it starts over. */
const LASTS_MS = 60_000
/** Moves under way at once, so nobody fills the memory with them. */
const MAX_MOVES = 200

interface Move {
  startedAt: number
  /** The sign-in the browser kept as a cookie, once it brought it. */
  token: string | null
}

const moves = new Map<string, Move>()

/**
 * A browser signed in before the network was encrypted keeps its sign-in as a
 * cookie no page can read, sent only on the open connection. Its page asks
 * for a move inside the encrypted link, has the browser bring the cookie to
 * it, and gets the new sign-in inside the link: what crosses in the open is
 * the old sign-in, once more, and a code that is worth nothing without it.
 */
export function startMove(): string {
  const now = Date.now()
  for (const [code, { startedAt }] of moves) {
    if (now - startedAt > LASTS_MS) moves.delete(code)
  }
  if (moves.size >= MAX_MOVES) throw new Error('Too many devices moving')
  const code = randomBytes(24).toString('base64url')
  moves.set(code, { startedAt: now, token: null })
  return code
}

/** The browser brought its cookie to a move; false: no such move. */
export function bringToMove(code: string, token: string): boolean {
  const move = moves.get(code)
  if (!move || move.token !== null) return false
  move.token = token
  return true
}

/** The sign-in a move brought, once; null: none, or too late. */
export function finishMove(code: string): string | null {
  const move = moves.get(code)
  moves.delete(code)
  if (!move || Date.now() - move.startedAt > LASTS_MS) return null
  return move.token
}
