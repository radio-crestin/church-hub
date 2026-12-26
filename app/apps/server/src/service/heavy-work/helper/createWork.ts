import { runOnce } from './runOnce'
import { connectDatabase } from '../../../db'
import { beginJournal } from '../../../db/beginJournal'
import { HeavyJobError } from '../errors'
import type { FromHelper, HeavyWork, ToHelper } from '../types'

/** A piece written to the database that takes longer is stuck. */
const WRITE_LIMIT_MS = 10_000

type Question =
  | { type: 'rest' }
  | { type: 'write'; limitMs: number }
  | { type: 'ask'; question: unknown }

/** What a job asks of the server, as messages to it, and the way back. */
export function createWork(tell: (message: FromHelper) => void) {
  const waiting = new Map<number, PromiseWithResolvers<unknown>>()
  let lastId = 0
  let jobId = ''
  let connected = false

  const ask = (question: Question) => {
    const answered = Promise.withResolvers<unknown>()
    lastId++
    waiting.set(lastId, answered)
    tell({ ...question, id: lastId })
    return answered.promise
  }

  const work: HeavyWork = {
    tell: (message) => tell({ type: 'tell', message }),
    ask: (question) => ask({ type: 'ask', question }),
    rest: () => ask({ type: 'rest' }) as ReturnType<HeavyWork['rest']>,
    async write(piece, limitMs = WRITE_LIMIT_MS) {
      await ask({ type: 'write', limitMs })
      try {
        const result = piece()
        beginJournal()
        return result
      } finally {
        tell({ type: 'written' })
      }
    },
    once: (step, piece, limitMs) =>
      work.write(() => runOnce(jobId, step, piece), limitMs),
    expect: (ms) => tell({ type: 'expect', ms }),
  }

  return {
    work,
    answer({ id, value, failure }: Extract<ToHelper, { type: 'answer' }>) {
      const answered = waiting.get(id)
      waiting.delete(id)
      if (failure) answered?.reject(new HeavyJobError(failure))
      else answered?.resolve(value)
    },
    startJob(id: string) {
      jobId = id
      if (!connected) connectDatabase()
      connected = true
    },
  }
}
