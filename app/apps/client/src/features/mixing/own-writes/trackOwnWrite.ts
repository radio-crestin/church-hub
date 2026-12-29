import { beginOwnWrite, type OpenWrite } from './ownWrites'
import { MixingRequestError } from '../service/MixingRequestError'
import type { Answer } from '../service/requestData'

/** Sends one request of an own write (`write`, which its sender ends), telling it what the request logged. */
export async function sendOwnWrite<T>(
  send: () => Promise<Answer<T>>,
  write: OpenWrite,
): Promise<T> {
  try {
    const { data, changeGroups } = await send()
    write.answered(changeGroups)
    return data
  } catch (error) {
    if (error instanceof MixingRequestError) write.refused(error.changeGroups)
    else write.unanswered()
    throw error
  }
}

/** Sends a request that is an own write by itself. */
export async function trackOwnWrite<T>(
  send: () => Promise<Answer<T>>,
): Promise<T> {
  const write = beginOwnWrite()
  try {
    return await sendOwnWrite(send, write)
  } finally {
    write.end()
  }
}
