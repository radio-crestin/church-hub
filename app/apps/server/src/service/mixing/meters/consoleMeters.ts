import type { X32Driver } from '@church-hub/mixer-osc'

import { foldMeterBank, type HeldLevel } from './foldMeterBank'
import { frameThrottle } from './frameThrottle'
import { meterDemand } from './meterWatches'
import type {
  GainReduction,
  LevelsFrame,
  MeterSet,
  RtaFrame,
  StripLevel,
} from './types'
import { currentSession } from '../console/consoleConnection'
import { mixingLogger } from '../logger'

/** Frames go out at most this often (20 a second); pages draw between them at their display's rate. */
const FRAME_MS = 50

type FrameListener = (
  frame:
    | { set: 'levels'; frame: LevelsFrame }
    | { set: 'rta'; frame: RtaFrame },
) => void

interface Attached {
  driver: X32Driver
  stopLevels: (() => void) | null
  stopRta: (() => void) | null
  rtaSource: string | null
}

const listeners = new Set<FrameListener>()
let attached: Attached | null = null

/** Every frame the console's meters make while someone watches them; returns the unsubscribe. */
export function onMeterFrame(listener: FrameListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function emit(event: Parameters<FrameListener>[0]): void {
  for (const listener of listeners) {
    try {
      listener(event)
    } catch (error) {
      mixingLogger.error('A meter listener failed', { error: String(error) })
    }
  }
}

const toLevel = ({ left, right }: HeldLevel): StripLevel =>
  right === undefined ? left : [left, right]

/**
 * Holds the loudest level and deepest reduction of each strip between frames, and sends them as banks arrive, at most
 * every FRAME_MS. A frame is partial by design (the banks that came since the last one): the page merges each into its
 * strips (meterStore).
 */
function followLevels(driver: X32Driver): () => void {
  const levels = new Map<string, HeldLevel>()
  const reduction = new Map<string, GainReduction>()
  const frames = frameThrottle(() => {
    const frame: LevelsFrame = { levels: {}, gr: {} }
    for (const [strip, held] of levels) frame.levels[strip] = toLevel(held)
    for (const [strip, held] of reduction) frame.gr[strip] = held
    levels.clear()
    reduction.clear()
    emit({ set: 'levels', frame })
  }, FRAME_MS)
  const stop = driver.meterState.onUpdate((_address, bank) => {
    foldMeterBank(bank, levels, reduction)
    frames.poke()
  })
  return () => {
    stop()
    frames.stop()
  }
}

/** Sends the analyser's newest frame as it arrives, at most every FRAME_MS. */
function followRta(driver: X32Driver, source: string | null): () => void {
  let latest: number[] | null = null
  const frames = frameThrottle(() => {
    if (!latest) return
    const bins = latest.map((db) => Math.round(Math.max(-90, db) * 10) / 10)
    latest = null
    emit({ set: 'rta', frame: { bins, source } })
  }, FRAME_MS)
  const stop = driver.rtaState.onUpdate(({ bins }) => {
    latest = bins
    frames.poke()
  })
  return () => {
    stop()
    frames.stop()
  }
}

function stopLevels(current: Attached): void {
  current.stopLevels?.()
  current.stopLevels = null
  if (current.driver.isMetering) current.driver.stopMeters()
}

function stopRta(current: Attached): void {
  current.stopRta?.()
  current.stopRta = null
  if (current.driver.isRtaActive) current.driver.stopRta()
}

function detach(): void {
  if (!attached) return
  if (attached.driver.isConnected()) {
    stopLevels(attached)
    stopRta(attached)
  } else {
    attached.stopLevels?.()
    attached.stopRta?.()
  }
  attached = null
}

/** Points the analyser at a strip; false when the console can't, or refused (the analyser then measures what the console has chosen). */
async function pointRta(driver: X32Driver, source: string): Promise<boolean> {
  try {
    return await driver.setRtaSource(source)
  } catch (error) {
    mixingLogger.warn('The analyser could not be pointed at a strip', {
      source,
      error: String(error),
    })
    return false
  }
}

async function syncRta(
  current: Attached,
  source: string | null,
): Promise<void> {
  if (current.stopRta && current.rtaSource === source) return
  stopRta(current)
  const pointed = source ? await pointRta(current.driver, source) : false
  if (attached !== current) return
  current.rtaSource = pointed ? source : null
  current.stopRta = followRta(current.driver, current.rtaSource)
  current.driver.startRta()
}

let syncing: Promise<void> = Promise.resolve()

/**
 * Makes the console stream exactly what is watched (CH-259): its level
 * meters while anyone watches levels, its analyser (pointed at the newest
 * watcher's strip) while anyone watches it, and nothing otherwise. Call it
 * whenever a watch or the connection changes. Syncs run one at a time, each
 * on the demand of its own moment, so a watcher leaving while the analyser
 * is being pointed is never missed.
 */
export function syncConsoleMeters(): Promise<void> {
  syncing = syncing.then(syncOnce).catch((error) => {
    mixingLogger.warn('Meters could not follow the watchers', {
      error: String(error),
    })
  })
  return syncing
}

async function syncOnce(): Promise<void> {
  const driver = currentSession()?.driver ?? null
  if (attached && attached.driver !== driver) detach()
  if (!driver) return
  attached ??= { driver, stopLevels: null, stopRta: null, rtaSource: null }
  const current = attached
  const demand = meterDemand()
  try {
    if (demand.levels && !current.stopLevels) {
      current.stopLevels = followLevels(driver)
      driver.startMeters()
    }
    if (!demand.levels && current.stopLevels) stopLevels(current)
    if (demand.rta && driver.hasRta) await syncRta(current, demand.rtaSource)
    if (!demand.rta && current.stopRta) stopRta(current)
  } catch (error) {
    mixingLogger.warn('Meters could not follow the watchers', {
      error: String(error),
    })
  }
}

/** The strip the analyser measures now; null for the console's own choice or when it isn't streaming. */
export function rtaSourceNow(): string | null {
  return attached?.stopRta ? attached.rtaSource : null
}

/** Whether the connected console streams a set now. */
export function isStreaming(set: MeterSet): boolean {
  if (!attached) return false
  return set === 'levels'
    ? attached.stopLevels !== null
    : attached.stopRta !== null
}
