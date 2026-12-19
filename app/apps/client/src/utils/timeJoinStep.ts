import { createLogger } from './logger'

/** VITE_DEBUG=timing:join (or timing:*) turns these logs on. */
export const JOIN_TIMING = 'timing:join'

const logger = createLogger(JOIN_TIMING)

/**
 * `work`'s outcome, with how long it took logged at debug level as `step`:
 * each step of joining a church and reaching its computer, so a slow join
 * shows on the phone's console where its time goes.
 */
export async function timeJoinStep<T>(
  step: string,
  work: () => Promise<T>,
): Promise<T> {
  const start = performance.now()
  try {
    return await work()
  } finally {
    logger.debug(`${step}: ${Math.round(performance.now() - start)} ms`)
  }
}
