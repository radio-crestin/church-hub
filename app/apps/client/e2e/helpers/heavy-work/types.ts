import type { APIRequestContext } from '@playwright/test'

import type { ExtraServer } from '../extra-server'
import type { FakeS3 } from '../fake-s3'

export interface OperatorReport {
  /** Each press: when it was due, and how long until its answer, and until the projector heard. */
  slides: { kind: string; due: number; answeredMs: number; shownMs: number }[]
  /** Song searches, and settings saved, in ms. */
  reads: number[]
  saves: number[]
  /** Answers that were an error, or not the slide pressed for. */
  failed: string[]
  /** What the server says held its thread meanwhile (utils/stallWatch.ts). */
  held: string[]
}

/** The church the heavy jobs work on. */
export interface HeavyChurch {
  server: ExtraServer
  api: APIRequestContext
  s3: FakeS3
  /** A folder of the test's own. */
  folder: string
  /** A category whose songs no job changes, and how many it has. */
  libraryId: number
  librarySongs: number
}

/**
 * One heavy job as a person starts it. `round` names what it works on, so a
 * job done again never meets what it did before.
 */
export interface HeavyJobCase {
  /** Its name in the server's HEAVY_JOBS; null: work that needs no helper. */
  job: string | null
  /** What it needs before it starts. */
  prepare?: (round: string) => Promise<void>
  /** Starts it, and waits for its answer. */
  run: (round: string) => Promise<void>
  /** Whether a part of it is saved, and a part isn't: the worst moment to stop it. */
  isHalfway?: (round: string) => boolean
  /** Once nothing runs any more: nothing is missing, and nothing is there twice. */
  check: (round: string) => Promise<void> | void
}
