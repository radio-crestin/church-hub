import { asFailure } from './asFailure'
import type { Helper } from './startHelper'
import type { FromHelper, HeavyJobFailure, ToHelper } from './types'
import { takeWriteTurn } from '../../db/writeTurns'
import { createLogger } from '../../utils/logger'

const logger = createLogger('heavy-work')

/** A turn to write that is worth a line in the log: saves waited that long. */
const LONG_WRITE_MS = 300

/**
 * A helper that says nothing for this long is stuck, unless the job said
 * its next piece takes longer (HeavyWork.expect). A test may shorten it.
 */
const TEST_LIMIT_MS = Number(process.env.CHURCH_HUB_HEAVY_JOB_QUIET_MS)
const QUIET_LIMIT_MS = TEST_LIMIT_MS || 60_000
const CHECK_EVERY_MS = 500

/** How one try of a job ended. */
export type HelperEnd =
  | { type: 'done'; result: unknown }
  | { type: 'failed'; failure: HeavyJobFailure }
  /** The process hung (and was stopped), crashed, or was stopped from here. */
  | { type: 'stopped'; why: string }

export interface HelperListener {
  onTell?: (message: unknown) => void
  onAsk?: (question: unknown) => unknown
  /** Whether it should give way to a service now (HeavyWork.rest). */
  onRest: () => { background: boolean; serviceInProgress: boolean }
}

/**
 * Runs one job in a helper process and watches over it: its writes take
 * their turn (writeTurns), and one that stops answering is stopped.
 */
export function superviseHelper(
  helper: Helper,
  run: Extract<ToHelper, { type: 'run' }>,
  { onTell, onAsk, onRest }: HelperListener,
): Promise<HelperEnd> {
  let endTurn: (() => void) | null = null
  /** When it counts as stuck; none while it waits for the server. */
  let deadline = Date.now() + QUIET_LIMIT_MS
  let lastCheck = Date.now()
  let stuck = false
  let ended = false

  const within = (ms: number) => {
    deadline = Date.now() + Math.min(ms, TEST_LIMIT_MS || ms)
  }
  const writesUntil = async (id: number, limitMs: number) => {
    const end = await takeWriteTurn()
    // Gone while it waited: nobody would end the turn.
    if (ended) return end()
    const began = performance.now()
    endTurn = () => {
      end()
      const wrote = performance.now() - began
      if (wrote < LONG_WRITE_MS) return
      logger.warning(`${run.job} wrote for ${wrote.toFixed(0)}ms at once`)
    }
    within(limitMs)
    helper.send({ type: 'answer', id, value: null })
  }
  const answer = async (id: number, find: () => unknown) => {
    const answered = await Promise.try(find).then(
      (value) => ({ value }),
      (error) => ({ value: null, failure: asFailure(error) }),
    )
    if (ended) return
    within(QUIET_LIMIT_MS)
    helper.send({ type: 'answer', id, ...answered })
  }

  return new Promise<HelperEnd>((resolve) => {
    const finish = (end: HelperEnd) => {
      if (ended) return
      ended = true
      clearInterval(watch)
      endTurn?.()
      resolve(end)
    }
    const watch = setInterval(() => {
      const now = Date.now()
      const late = now - lastCheck > CHECK_EVERY_MS * 4
      lastCheck = now
      // The computer slept, or the server was busy: its word may be on its way.
      if (late) deadline = Math.max(deadline, now + CHECK_EVERY_MS * 4)
      if (now < deadline) return
      stuck = true
      helper.stop()
    }, CHECK_EVERY_MS)

    helper.onMessage = (message: FromHelper) => {
      if (ended) return
      within(QUIET_LIMIT_MS)
      switch (message.type) {
        case 'tell':
          return onTell?.(message.message)
        case 'expect':
          return within(message.ms)
        case 'rest':
          deadline = Number.POSITIVE_INFINITY
          return void answer(message.id, onRest)
        case 'ask':
          deadline = Number.POSITIVE_INFINITY
          return void answer(message.id, () => onAsk?.(message.question))
        case 'write':
          deadline = Number.POSITIVE_INFINITY
          return void writesUntil(message.id, message.limitMs)
        case 'written':
          endTurn?.()
          endTurn = null
          return
        case 'done':
          return finish(message)
        case 'failed':
          return finish(message)
      }
    }
    void helper.exited.then((how) =>
      finish({ type: 'stopped', why: stuck ? 'stopped answering' : how }),
    )
    try {
      helper.send(run)
    } catch {
      // Gone while it waited for a job, not noticed yet: another one is started.
      helper.stop()
    }
  })
}
