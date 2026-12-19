import { activeEngineSlots } from './activeEngineSlots'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { getActiveConsole } from '../../tools/getActiveConsole'
import { runConsoleSlots } from '../chain/runConsoleSlots'

/** The wait before the first try to run the slots again; it doubles each try, up to MAX_WAIT_MS. */
const FIRST_WAIT_MS = 1_000
const MAX_WAIT_MS = 30_000
/** Tries before it gives up and says so. */
export const MAX_RESTARTS = 8
/** An engine that stayed up this long since it came back starts counting its tries again. */
const STEADY_MS = 60_000

/** The engine's comeback after the audio process died, as the Host FX page shows it. */
export interface EngineRecovery {
  /** `restarting`: a try is due; `failed`: it gave up (connecting the console again tries again). */
  state: 'restarting' | 'failed'
  /** The try under way or due (1-based); for `failed`, how many were made. */
  attempt: number
  /** Tries it makes before it gives up. */
  max: number
}

let recovery: EngineRecovery | null = null
let attempts = 0
let backAt = 0
let timer: ReturnType<typeof setTimeout> | undefined

/** The engine's comeback under way or given up, or null. */
export function engineRecovery(): EngineRecovery | null {
  return recovery
}

function say(next: EngineRecovery | null): void {
  recovery = next
  emitMixingEvent({ type: 'hostfx' })
}

function scheduleRestart(): void {
  if (timer) return
  if (attempts >= MAX_RESTARTS) {
    mixingLogger.error('Host FX: the effects did not come back, given up', {
      attempts,
    })
    say({ state: 'failed', attempt: attempts, max: MAX_RESTARTS })
    return
  }
  const wait = Math.min(FIRST_WAIT_MS * 2 ** attempts, MAX_WAIT_MS)
  say({ state: 'restarting', attempt: attempts + 1, max: MAX_RESTARTS })
  timer = setTimeout(() => void restart(), wait)
  timer.unref?.()
}

async function restart(): Promise<void> {
  timer = undefined
  attempts += 1
  const { console, status } = getActiveConsole()
  // No console to run: its connect runs its slots again.
  if (!console || status.state !== 'connected') return say(null)
  try {
    await runConsoleSlots(console.id)
    backAt = Date.now()
    mixingLogger.info('Host FX: the effects run again', { attempt: attempts })
    say(null)
  } catch (error) {
    mixingLogger.warn('Host FX: running the effects again failed', {
      attempt: attempts,
      error: String(error),
    })
    scheduleRestart()
  }
}

/**
 * The audio process stopped while it ran slots (it crashed, or was killed):
 * no slot runs any more, so the connected console's slots run again after
 * 1 s, 2 s, 4 s… (at most 30 s apart), until they do or MAX_RESTARTS tries
 * failed. An engine that keeps dying soon after it came back uses up the tries.
 */
export function engineExited(): void {
  if (activeEngineSlots.size === 0) return
  activeEngineSlots.clear()
  if (Date.now() - backAt > STEADY_MS) attempts = 0
  scheduleRestart()
}

/** A console connected: its slots run from scratch, so a comeback under way or given up is over. */
export function endEngineRecovery(): void {
  clearTimeout(timer)
  timer = undefined
  attempts = 0
  if (recovery) say(null)
}

/**
 * A slot runs again (an edit, a ping): a comeback that gave up is over. One
 * under way keeps counting its tries, so an engine that keeps dying still
 * gives up.
 */
export function engineRunsAgain(): void {
  if (recovery?.state === 'failed') endEngineRecovery()
}
