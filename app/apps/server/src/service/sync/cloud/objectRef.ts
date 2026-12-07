/**
 * An object of a church's bucket as head.json lists it (churchhub-backend
 * src/sync/types.ts): the seq it was written at, and its key.
 */
export interface ObjectRef {
  seq: number
  /** Relative to the church's read URL. */
  key: string
}
