import { runOnce } from './runOnce'
import { connectDatabase } from '../../../db'
import type { FromHelper, HeavyWork } from '../types'

/** A piece written to the database that takes longer is stuck. */
const WRITE_LIMIT_MS = 10_000

type Question =
  | { type: 'rest' }
  | { type: 'write'; limitMs: number }
  | { type: 'ask'; question: unknown }

/** What a job asks of the server, as messages to it, and the way back. */
export function createWork(tell: (message: FromHelper) => void) {
  const waiting = new Map<number, (value: unknown) => void>()
  let lastId = 0
  let jobId = ''
  let connected = false

  const ask = (question: Question) =>
    new Promise<unknown>((resolve) => {
      lastId++
      waiting.set(lastId, resolve)
      tell({ ...question, id: lastId })
    })

  const work: HeavyWork = {
    tell: (message) => tell({ type: 'tell', message }),
    ask: (question) => ask({ type: 'ask', question }),
    rest: () => ask({ type: 'rest' }) as ReturnType<HeavyWork['rest']>,
    async write(piece, limitMs = WRITE_LIMIT_MS) {
      await ask({ type: 'write', limitMs })
      try {
        return piece()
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
    answer(id: number, value: unknown) {
      waiting.get(id)?.(value)
      waiting.delete(id)
    },
    startJob(id: string) {
      jobId = id
      if (!connected) connectDatabase()
      connected = true
    },
  }
}
