/**
 * Messages over a WebRTC data channel, whole: one too long for a single
 * data channel message travels as numbered pieces and is put back together.
 * The phone's side (client features/remote-access/tunnel/framing.ts) is the
 * same.
 */
const PIECE = 12_000
/**
 * The most pieces one message may have: a tunnel's largest body (64 MiB,
 * tunnelSession's TUNNEL_MAX_BODY_BYTES) as base64 JSON, with room to spare.
 */
const MAX_PIECES = 8_000
/** Messages being put back together at once. */
const MAX_PENDING = 32

interface Piece {
  piece: number
  index: number
  count: number
  data: string
}

interface Assembly {
  parts: string[]
  received: number
}

let nextId = 0

/** The data channel messages one message travels as. */
export function* framed(message: unknown): Generator<string> {
  const text = JSON.stringify(message)
  if (text.length <= PIECE) {
    yield text
    return
  }
  const id = ++nextId
  const count = Math.ceil(text.length / PIECE)
  for (let index = 0; index < count; index++) {
    const data = text.slice(index * PIECE, (index + 1) * PIECE)
    yield JSON.stringify({ piece: id, index, count, data } satisfies Piece)
  }
}

export function sendFramed(send: (text: string) => void, message: unknown) {
  for (const text of framed(message)) send(text)
}

const isWhole = (value: unknown, below: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < below

/** The piece, or an error for one no sender of ours makes. */
function readPiece(parsed: Partial<Piece>): Piece {
  const { piece, index, count, data } = parsed
  if (
    !Number.isInteger(piece) ||
    !isWhole(count, MAX_PIECES + 1) ||
    count < 1 ||
    !isWhole(index, count) ||
    typeof data !== 'string' ||
    data.length > PIECE
  ) {
    throw new Error('Malformed piece')
  }
  return { piece: piece as number, index, count, data }
}

/**
 * Feeds raw data channel text in; calls `onMessage` with each whole message.
 * Throws on a piece no sender of ours makes, or past MAX_PENDING messages
 * in flight, so a peer can't make it hold unbounded memory or loop.
 */
export function createUnframer(onMessage: (message: unknown) => void) {
  const pending = new Map<number, Assembly>()
  return (text: string) => {
    const parsed = JSON.parse(text)
    if (typeof parsed?.piece !== 'number') {
      onMessage(parsed)
      return
    }
    const { piece, index, count, data } = readPiece(parsed)
    let assembly = pending.get(piece)
    if (!assembly) {
      if (pending.size >= MAX_PENDING) throw new Error('Too many messages')
      assembly = { parts: new Array<string>(count), received: 0 }
      pending.set(piece, assembly)
    }
    if (assembly.parts.length !== count) throw new Error('Malformed piece')
    if (assembly.parts[index] === undefined) assembly.received++
    assembly.parts[index] = data
    if (assembly.received < count) return
    pending.delete(piece)
    onMessage(JSON.parse(assembly.parts.join('')))
  }
}
