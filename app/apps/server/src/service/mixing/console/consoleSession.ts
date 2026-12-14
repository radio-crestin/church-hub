import {
  OwnWrites,
  type ParameterValue,
  type X32Driver,
} from '@church-hub/mixer-osc'

import { type StripDef, stripAddresses, stripDefs } from './consoleLayout'
import { createDriver } from './createDriver'
import type { ConsoleValues } from './readStripValues'
import { toMixStrip } from './toMixStrip'
import { emitMixingEvent } from '../mixingEvents'
import type { ConsoleAddress, MixStrip } from '../types'

/** Strip changes go out together, at most this often. */
const STRIP_FLUSH_MS = 100

/** One connection to one console: its driver, the strip values it reported, and the strips changed since the last event. */
export interface ConsoleSession {
  address: ConsoleAddress
  driver: X32Driver
  values: ConsoleValues
  /** What Church Hub wrote, so the console's echo of it isn't taken for someone else's change. */
  ownWrites: OwnWrites
  strips: StripDef[]
  /** Which strip an address belongs to (name, colour, mute, fader). */
  stripOf: Map<string, StripDef>
  dirty: Set<StripDef>
  flushTimer: ReturnType<typeof setTimeout> | null
  heartbeat: ReturnType<typeof setInterval> | null
  missedBeats: number
  beating: boolean
}

export function createSession(address: ConsoleAddress): ConsoleSession {
  const strips = stripDefs(address.kind)
  const stripOf = new Map<string, StripDef>()
  for (const strip of strips) {
    for (const at of Object.values(stripAddresses(strip.id))) {
      stripOf.set(at, strip)
    }
  }
  return {
    address,
    driver: createDriver(address.kind),
    values: new Map(),
    ownWrites: new OwnWrites(),
    strips,
    stripOf,
    dirty: new Set(),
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

/** Stores a value the console reported or took; a strip's change goes out with the next flush. */
export function recordValue(
  session: ConsoleSession,
  { address, value }: Pick<ParameterValue, 'address' | 'value'>,
): void {
  const strip = session.stripOf.get(address)
  if (!strip || session.values.get(address) === value) return
  session.values.set(address, value)
  session.dirty.add(strip)
  session.flushTimer ??= setTimeout(() => flushStrips(session), STRIP_FLUSH_MS)
}

export function flushStrips(session: ConsoleSession): void {
  if (session.flushTimer) clearTimeout(session.flushTimer)
  session.flushTimer = null
  if (session.dirty.size === 0) return
  const strips = sessionStrips(session, [...session.dirty])
  session.dirty.clear()
  emitMixingEvent({ type: 'strips', strips })
}

export async function closeSession(session: ConsoleSession): Promise<void> {
  if (session.heartbeat) clearInterval(session.heartbeat)
  if (session.flushTimer) clearTimeout(session.flushTimer)
  session.heartbeat = null
  session.flushTimer = null
  await session.driver.disconnect()
}
