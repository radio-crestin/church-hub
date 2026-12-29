import {
  type ConsoleSession,
  closeSession,
  createSession,
  sessionStrips,
} from './consoleSession'
import { MixingNotConnectedError } from './mixingErrors'
import { readKeepingChanges } from './readKeepingChanges'
import { readStripValues } from './readStripValues'
import { reportValue } from './reportValue'
import { mixerTraits } from '../family/mixerTraits'
import { mixingLogger } from '../logger'
import { emitMixingEvent } from '../mixingEvents'
import type {
  ConsoleAddress,
  ConsoleIdentity,
  MixingStatus,
  MixState,
  MixStrip,
} from '../types'

/** How often the console is asked `/info`; it times out after 3 s. */
const HEARTBEAT_MS = 3000
/** Missed answers in a row before the console counts as gone (one lost UDP packet isn't). */
const MISSES_BEFORE_LOST = 2

let session: ConsoleSession | null = null
let status: MixingStatus = {
  state: 'disconnected',
  console: null,
  traits: null,
  error: null,
}

function setStatus(next: Omit<MixingStatus, 'traits'>): void {
  status = {
    ...next,
    traits: next.console ? mixerTraits(next.console.kind) : null,
  }
  mixingLogger.info('Mixer status', next)
  emitMixingEvent({ type: 'status', status })
}

/** Not a new status: nothing that acts on a console connecting has to act again. */
function noteLevels(current: ConsoleSession): void {
  const noLevels = current.driver.noLevels === true
  if (noLevels === (status.noLevels === true)) return
  const { noLevels: _was, ...rest } = status
  status = noLevels ? { ...rest, noLevels } : rest
  emitMixingEvent({ type: 'levels' })
}

export function getMixingStatus(): MixingStatus {
  return status
}

/** The connected console's session; throws MixingNotConnectedError while none answers. */
export function connectedSession(): ConsoleSession {
  if (!session || status.state !== 'connected') {
    throw new MixingNotConnectedError()
  }
  return session
}

/** The connected console's session, or null while none answers. */
export function currentSession(): ConsoleSession | null {
  return session && status.state === 'connected' ? session : null
}

/** Every strip as the console last reported it. */
export function readMixState(): MixState {
  const strips = sessionStrips(connectedSession())
  const main = strips.find((strip) => strip.kind === 'main')
  if (!main) throw new Error('A console layout without a main mix')
  const of = (...kinds: MixStrip['kind'][]) =>
    strips.filter((strip) => kinds.includes(strip.kind))
  return {
    channels: of('channel'),
    returns: of('auxin', 'fxreturn'),
    buses: of('bus'),
    fxSends: of('fxsend'),
    matrices: of('matrix'),
    extraMains: of('extramain'),
    dcas: of('dca'),
    main,
  }
}

function toIdentity(info: Record<string, string>): ConsoleIdentity {
  return {
    model: info.consoleModel ?? '',
    name: info.serverName ?? '',
    firmware: info.consoleVersion ?? '',
  }
}

/**
 * The console answered: read every strip again (it may have changed while
 * away), then report it connected. Its changes are heard before the read
 * begins, so none made from then on is missed.
 */
async function bringOnline(
  current: ConsoleSession,
  info: Record<string, string>,
): Promise<void> {
  let values: Awaited<ReturnType<typeof readStripValues>>
  try {
    await current.driver.listen?.(status.state === 'reconnecting')
    values = await readKeepingChanges(current, () =>
      readStripValues(current.driver, current.address.kind),
    )
  } catch (error) {
    mixingLogger.warn('Reading the mixer failed', { error: String(error) })
    if (current === session) markLost(current)
    return
  }
  if (current !== session) return
  current.values = values
  current.missedBeats = 0
  setStatus({
    state: 'connected',
    console: { ...current.address, ...toIdentity(info) },
    error: null,
  })
  emitMixingEvent({ type: 'strips', strips: sessionStrips(current) })
}

function markLost(current: ConsoleSession): void {
  if (status.state === 'reconnecting') return
  setStatus({
    state: 'reconnecting',
    console: status.console,
    error: 'no_answer',
  })
  current.dirty.clear()
}

/** Asks the console `/info`: two misses in a row lose it, an answer after that brings it back. */
async function heartbeat(current: ConsoleSession): Promise<void> {
  if (current.beating) return
  current.beating = true
  try {
    const info = await current.driver.getInfo()
    if (current !== session) return
    if (info.error) {
      current.missedBeats += 1
      if (current.missedBeats >= MISSES_BEFORE_LOST) markLost(current)
      return
    }
    current.missedBeats = 0
    if (status.state !== 'connected') await bringOnline(current, info)
    if (current === session) noteLevels(current)
  } catch (error) {
    mixingLogger.warn('Mixer heartbeat failed', { error: String(error) })
  } finally {
    current.beating = false
  }
}

/**
 * Connects to a console and keeps the connection: its strips are read, its
 * changes followed (/xremote), and it is asked `/info` every few seconds. A
 * console that doesn't answer is retried (`reconnecting`) until disconnected.
 */
export async function connectConsole(
  address: ConsoleAddress,
): Promise<MixingStatus> {
  await disconnectConsole()
  const current = createSession(address)
  session = current
  setStatus({ state: 'connecting', console: address, error: null })
  try {
    await current.driver.connect({ ip: address.host, port: address.port })
  } catch (error) {
    mixingLogger.error('Mixer connect failed', { error: String(error) })
    if (current !== session) return status
    session = null
    setStatus({
      state: 'disconnected',
      console: address,
      error: 'connect_failed',
    })
    return status
  }
  // Another connect or a disconnect came while this one waited.
  if (current !== session) return status
  current.driver.startMonitoring((change) => reportValue(current, change))
  // Its first beat: another, while this one still reads the console, would read it again.
  current.beating = true
  current.heartbeat = setInterval(() => void heartbeat(current), HEARTBEAT_MS)
  try {
    const info = await current.driver.getInfo()
    if (current !== session) return status
    if (info.error) {
      setStatus({ state: 'reconnecting', console: address, error: 'no_answer' })
    } else {
      await bringOnline(current, info)
    }
    return status
  } finally {
    current.beating = false
  }
}

export async function disconnectConsole(): Promise<MixingStatus> {
  const current = session
  session = null
  if (current) await closeSession(current)
  if (status.state !== 'disconnected' || status.console) {
    setStatus({ state: 'disconnected', console: null, error: null })
  }
  return status
}
