import { getRawDatabase } from './connection'
import { HEAVY_JOBS } from '../../../../../../server/src/service/heavy-work/heavyJobs'
import type { HeavyJobOptions } from '../../../../../../server/src/service/heavy-work/runHeavyJob'
import type {
  HeavyJobName,
  HeavyWork,
} from '../../../../../../server/src/service/heavy-work/types'
import { yieldToRequests } from '../../../../../../server/src/utils/requestPriority'

/**
 * `service/heavy-work/runHeavyJob.ts` in the browser build: no processes
 * there, so a job runs in the server's own worker, letting the page's
 * requests go first between its pieces.
 */
export async function runHeavyJob<Result>(
  job: HeavyJobName,
  task: unknown,
  { onTell, onAsk, onRest }: HeavyJobOptions = {},
): Promise<Result> {
  const inTurn = async <T>(piece: () => T): Promise<T> => {
    await yieldToRequests()
    return piece()
  }
  const work: HeavyWork = {
    tell: (message) => onTell?.(message),
    ask: async (question) => onAsk?.(question),
    rest: async () => {
      await yieldToRequests()
      return onRest?.() ?? { background: false, serviceInProgress: false }
    },
    write: inTurn,
    once: (_step, piece) =>
      inTurn(
        () => getRawDatabase().transaction(piece)() as ReturnType<typeof piece>,
      ),
    expect: () => {},
  }
  const perform = await HEAVY_JOBS[job]()
  return (await perform(task as never, work)) as Result
}

export const withHeavyJobsPaused = <T>(replace: () => Promise<T>) => replace()
export const listHeavyJobs = () => []
export const stopHeavyJobs = () => {}
