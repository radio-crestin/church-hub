import type { SyncEntityType } from '../../../../db/schema/sync'
import type { Method } from '../syncServiceRequest'

/** What one round did. */
export interface RoundResult {
  outcome: 'done' | 'conflict' | 'unchanged'
  applied: number
  pushed: boolean
  reported: number
}

/** How much a round may do in the server itself; more is a helper's. */
export interface RoundLimits {
  /** Rows sent and received together. */
  rows: number
  /** Segments of the church's change log read. */
  segments: number
  /** Bytes of one download, as they come (gzipped). */
  bytes: number
}

/** What a helper needs of the server's memory for its round. */
export interface RoundTask {
  heldBack: SyncEntityType[]
  /** Reads the whole church again, for what an older version skipped. */
  readsAgain: boolean
}

/** A request of the helper's round that the server sends for it. */
export interface RoundRequest {
  method: Method
  path: string
  gzippedJson?: Uint8Array<ArrayBuffer>
}
