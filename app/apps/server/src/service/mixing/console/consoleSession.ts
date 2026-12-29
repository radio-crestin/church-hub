import {
  type ConsoleDriver,
  OwnWrites,
  type ParameterValue,
} from '@church-hub/mixer-osc'

import { type StripDef, stripAddresses, stripDefs } from './consoleLayout'
import { createDriver } from './createDriver'
import { mixParamOfAddress } from './mixParamOfAddress'
import { modelResets } from './modelBlocks'
import type { ConsoleValues } from './readStripValues'
import { toMixStrip } from './toMixStrip'
import { mixTargetKey } from '../changes/mixValueKey'
import { emitMixingEvent } from '../mixingEvents'
import type { ConsoleAddress, MixStrip } from '../types'

/** Strip changes go out together, at most this often. */
const STRIP_FLUSH_MS = 100

/** One connection to one console: its driver, the strip values it reported, and the strips changed since the last event. */
export interface ConsoleSession {
  address: ConsoleAddress
  driver: ConsoleDriver
  values: ConsoleValues
  /** For each read under way, the addresses changed since it began (readKeepingChanges). */
  changedDuringReads: Set<Set<string>>
  /** What Church Hub wrote, so the console's echo of it isn't taken for someone else's change. */
  ownWrites: OwnWrites
  strips: StripDef[]
  /** Which strip an address belongs to (name, colour, mute, fader). */
  stripOf: Map<string, StripDef>
  dirty: Set<StripDef>
  /** Targets (mixTargetKey) with other parameters changed since the last event. */
  dirtyTargets: Set<string>
  flushTimer: ReturnType<typeof setTimeout> | null
  heartbeat: ReturnType<typeof setInterval> | null
  missedBeats: number
  beating: boolean
}

export function createSession(address: ConsoleAddress): ConsoleSession {
  const strips = stripDefs(address.kind)
  const stripOf = new Map<string, StripDef>()
  for (const strip of strips) {
    for (const at of Object.values(stripAddresses(strip))) {
      stripOf.set(at, strip)
    }
  }
  return {
    address,
    driver: createDriver(address.kind),
    values: new Map(),
    changedDuringReads: new Set(),
    ownWrites: new OwnWrites(),
    strips,
    stripOf,
    dirty: new Set(),
    dirtyTargets: new Set(),
    flushTimer: null,
    heartbeat: null,
    missedBeats: 0,
    beating: false,
  }
}

export function sessionStrips(
  session: ConsoleSession,
  defs = session.strips,
): MixStrip[] {
  return defs.map((def) => toMixStrip(def, session.values))
}

/**
 * Stores a value the console reported or took; the change goes out with the
 * next flush: a strip's desk values as strips, any other parameter as its target.
 */
export function recordValue(
  session: ConsoleSession,
  { address, value }: Pick<ParameterValue, 'address' | 'value'>,
): void {
  noteChanged(session, address)
  if (session.values.get(address) === value) return
  session.values.set(address, value)
  // Another model has other settings: what was known of the last one's is no longer so.
  if (session.address.kind === 'wing') {
    for (const own of modelResets(session.address.kind, address)) {
      session.values.delete(own)
      noteChanged(session, own)
    }
  }
  const strip = session.stripOf.get(address)
  if (strip) session.dirty.add(strip)
  else session.dirtyTargets.add(mixTargetKey(mixParamOfAddress(address).target))
  session.flushTimer ??= setTimeout(() => flushStrips(session), STRIP_FLUSH_MS)
}

function noteChanged(session: ConsoleSession, address: string): void {
  for (const changed of session.changedDuringReads) changed.add(address)
}

export function flushStrips(session: ConsoleSession): void {
  if (session.flushTimer) clearTimeout(session.flushTimer)
  session.flushTimer = null
  if (session.dirty.size > 0) {
    const strips = sessionStrips(session, [...session.dirty])
    session.dirty.clear()
    emitMixingEvent({ type: 'strips', strips })
  }
  if (session.dirtyTargets.size > 0) {
    const targets = [...session.dirtyTargets]
    session.dirtyTargets.clear()
    emitMixingEvent({ type: 'params', targets })
  }
}

export async function closeSession(session: ConsoleSession): Promise<void> {
  if (session.heartbeat) clearInterval(session.heartbeat)
  if (session.flushTimer) clearTimeout(session.flushTimer)
  session.heartbeat = null
  session.flushTimer = null
  await session.driver.disconnect()
}
