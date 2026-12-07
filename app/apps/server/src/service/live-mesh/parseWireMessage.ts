import type { MeshMessage, MeshPeer, WireMessage } from './types'

const LIVE_ID = /^[A-Za-z0-9_-]{8,64}$/
/** Above the backend's 128 KiB live state, with room for a relay's envelope. */
const MAX_WIRE_CHARS = 192 * 1024
/** A log segment, as the backend names it under the church's read path. */
const SEGMENT_KEY = /^log\/[A-Za-z0-9_-]+\.json\.gz$/

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isSeq = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0

function isSegment(value: unknown): boolean {
  if (value === null) return true
  return (
    isObject(value) &&
    isSeq(value.seq) &&
    typeof value.key === 'string' &&
    SEGMENT_KEY.test(value.key)
  )
}

function isMeshMessage(value: unknown): value is MeshMessage {
  if (!isObject(value)) return false
  if (value.type === 'live') {
    return (
      typeof value.id === 'string' &&
      LIVE_ID.test(value.id) &&
      isObject(value.state) &&
      value.state.v === 1 &&
      isSeq(value.prevSeq)
    )
  }
  if (value.type === 'changes') {
    return (
      isSeq(value.seq) &&
      isSeq(value.prevSeq) &&
      // One write is one seq: a notice that skips some is no notice.
      value.seq === value.prevSeq + 1 &&
      isSegment(value.segment) &&
      (value.segment === null || (value.segment as Json).seq === value.seq)
    )
  }
  return false
}

function isPeer(value: unknown): value is MeshPeer {
  return (
    isObject(value) &&
    typeof value.peerId === 'string' &&
    typeof value.deviceId === 'string' &&
    (value.userId === null || typeof value.userId === 'string') &&
    typeof value.isServer === 'boolean' &&
    typeof value.canControl === 'boolean'
  )
}

/**
 * A data channel's message, when it is one the mesh speaks; else null. A
 * peer is trusted only as far as its ticket says, and what it sends is
 * checked as any input.
 */
export function parseWireMessage(text: string): WireMessage | null {
  if (text.length > MAX_WIRE_CHARS) return null
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(value)) return null
  if (value.type === 'ticket') {
    return typeof value.ticket === 'string'
      ? { type: 'ticket', ticket: value.ticket }
      : null
  }
  if (value.type === 'relay') {
    return isPeer(value.from) && isMeshMessage(value.message)
      ? { type: 'relay', from: value.from, message: value.message }
      : null
  }
  return isMeshMessage(value) ? value : null
}
