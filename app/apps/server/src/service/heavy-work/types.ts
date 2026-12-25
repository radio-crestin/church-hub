import type { HEAVY_JOBS } from './heavyJobs'
import type { HeldKeys } from '../secret-store/keyRing'

export type HeavyJobName = keyof typeof HEAVY_JOBS

/** What a heavy job may ask of the server while it works. */
export interface HeavyWork {
  /** Tells the server how far it is, or anything its caller listens to. */
  tell(message: unknown): void
  /** Asks its caller something, and waits for the answer (or its error). */
  ask(question: unknown): Promise<unknown>
  /**
   * Between two pieces of work: a job in the background learns whether it
   * should stop for a service.
   */
  rest(): Promise<{ background: boolean; serviceInProgress: boolean }>
  /**
   * Writes one small piece to the database, in the job's turn: the app's
   * saves go first, and wait while it runs.
   */
  write<T>(piece: () => T, limitMs?: number): Promise<T>
  /**
   * A piece written exactly once, in one transaction: a job started again
   * after a stop gets the first answer, and goes on after it.
   */
  once<T>(step: string, piece: () => T, limitMs?: number): Promise<T>
  /** The next piece may take this long before the job counts as stuck. */
  expect(ms: number): void
}

/**
 * One heavy job. It may be stopped at any moment and started again with the
 * same task: it then ends the work, and never does a piece twice.
 */
export type HeavyJob<Task, Result> = (
  task: Task,
  work: HeavyWork,
) => Result | Promise<Result>

export interface HeavyJobFailure {
  name: string
  message: string
  /** The error's own plain fields (a status, a code). */
  details: Record<string, unknown>
}

export type ToHelper =
  | {
      type: 'run'
      jobId: string
      job: HeavyJobName
      task: unknown
      /** Whose changes the job makes (db/actingUser). */
      actor: string | null
      /** The server's data keys, to read and save secrets with. */
      keys: HeldKeys
    }
  | { type: 'answer'; id: number; value: unknown; failure?: HeavyJobFailure }

export type FromHelper =
  | { type: 'ready' }
  | { type: 'tell'; message: unknown }
  | { type: 'ask'; id: number; question: unknown }
  | { type: 'rest'; id: number }
  | { type: 'write'; id: number; limitMs: number }
  | { type: 'written' }
  | { type: 'expect'; ms: number }
  | { type: 'done'; result: unknown }
  | { type: 'failed'; failure: HeavyJobFailure }
