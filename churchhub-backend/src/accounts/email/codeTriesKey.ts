import type { SyncStore } from '../../sync/state/ChurchState'
import { codeObjectKey } from '../storedCode'

/** Where the tries at an address's code are counted, beside the codes (so they expire with them). */
export const codeTriesKey = (store: SyncStore, email: string): Promise<string> =>
  codeObjectKey(store, `tries:${email}`)
