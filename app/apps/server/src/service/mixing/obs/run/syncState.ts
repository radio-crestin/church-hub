import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { obsSyncDir } from './obsSyncDir'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import type { HeldSound, RunStatus, SyncApplied, SyncRun } from '../types'

export interface SyncState {
  /** The current or last sync test. */
  run: SyncRun | null
  /** The last change Church Hub made to OBS's sync settings, for undo. */
  applied: SyncApplied | null
  /** The mixer's sounds in OBS, kept in sync with the cameras from the last apply on. */
  sounds?: HeldSound[]
  /** The mixer's sound card against this computer's clock, in parts per million, once it was watched long enough. */
  cardPpm?: number
  /** When OBS opened an input that was made, or got another device, while OBS ran (epoch ms). */
  inputsOpened?: Record<string, number>
  /** The card of an input OBS has closed for a moment (hold/reopenInput.ts). */
  closed?: Record<string, string>
}

export const ACTIVE_STATUSES: RunStatus[] = [
  'waiting',
  'recording',
  'analyzing',
]

let state: SyncState | null = null
/** The test this server runs now; a test the file holds from before a restart is not. */
let liveRunId: string | null = null

const stateFile = () => join(obsSyncDir(), 'state.json')

function load(): SyncState {
  try {
    return JSON.parse(readFileSync(stateFile(), 'utf8')) as SyncState
  } catch {
    return { run: null, applied: null }
  }
}

/**
 * The sync test and the last apply, kept in a file so a test cut short by
 * a restart can still put OBS back. Read on first use.
 */
export function syncState(): SyncState {
  state ??= load()
  return state
}

/** Writes the state and tells the Mixing pages on screen (`obs_sync`). */
export function saveSyncState(): void {
  const dir = obsSyncDir()
  mkdirSync(dir, { recursive: true })
  const temporary = `${stateFile()}.tmp`
  writeFileSync(temporary, JSON.stringify(syncState(), null, 2))
  renameSync(temporary, stateFile())
  emitMixingEvent({ type: 'obs_sync' })
  mixingLogger.debug('OBS sync state saved', {
    status: syncState().run?.status,
  })
}

/** Starts a test in this server. */
export function setLiveRun(run: SyncRun): void {
  syncState().run = run
  liveRunId = run.id
  saveSyncState()
}

/** Changes the current test and saves it. */
export function patchRun(patch: Partial<SyncRun>): void {
  const { run } = syncState()
  if (!run) return
  Object.assign(run, patch, { updatedAt: new Date().toISOString() })
  saveSyncState()
}

/** The test this server runs now, waiting, recording or analysing; null when none. */
export function liveRun(): SyncRun | null {
  const { run } = syncState()
  return run && run.id === liveRunId && ACTIVE_STATUSES.includes(run.status)
    ? run
    : null
}

/** A test the file holds as running that this server didn't start: cut short by a restart. */
export function staleRun(): SyncRun | null {
  const { run } = syncState()
  return run && run.id !== liveRunId && ACTIVE_STATUSES.includes(run.status)
    ? run
    : null
}
