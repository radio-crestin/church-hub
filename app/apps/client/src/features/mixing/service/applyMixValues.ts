import { requestAnswer } from './requestData'
import type { OpenWrite } from '../own-writes/ownWrites'
import { sendOwnWrite, trackOwnWrite } from '../own-writes/trackOwnWrite'
import type { MixValue } from '../types'
import type { MixGesture } from '../utils/createMixWriter'

/**
 * Writes the values to the console in order (needs mixing.control); a drag's
 * moves carry its gesture, so it is logged as one change. `write`: the own
 * write this is one request of, ended by its sender.
 */
export function applyMixValues(
  changes: MixValue[],
  gesture?: MixGesture,
  write?: OpenWrite,
): Promise<unknown> {
  const send = () =>
    requestAnswer(
      '/api/mixing/apply',
      gesture ? { changes, gesture } : { changes },
    )
  return write ? sendOwnWrite(send, write) : trackOwnWrite(send)
}
