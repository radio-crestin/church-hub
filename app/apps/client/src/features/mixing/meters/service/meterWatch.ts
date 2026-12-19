import { createLogger } from '~/utils/logger'
import { mixingRequest } from '../../service/mixingRequest'
import type { MeterSet } from '../types'

const logger = createLogger('mixing:meters')

type Send = (message: Record<string, unknown>) => Promise<boolean>

interface Demand {
  sets: MeterSet[]
  rtaSource: string | null
  since: number
}

const demands = new Map<symbol, Demand>()
let send: Send | null = null
/** This socket showed a ticket: it may watch meters until it reconnects. */
let granted = false
let lastSent = ''
let queue: Promise<void> = Promise.resolve()

/** What every meter on screen needs together; the newest analyser decides what it measures. */
function wanted(): { sets: MeterSet[]; rtaSource: string | null } {
  const sets = new Set<MeterSet>()
  let newest: Demand | null = null
  for (const demand of demands.values()) {
    for (const set of demand.sets) sets.add(set)
    if (
      demand.sets.includes('rta') &&
      (!newest || demand.since >= newest.since)
    ) {
      newest = demand
    }
  }
  return { sets: [...sets].sort(), rtaSource: newest?.rtaSource ?? null }
}

/** After a failed watch request (no ticket, the socket refused), it is tried again this much later. */
const RETRY_MS = 2000
let retry: ReturnType<typeof setTimeout> | null = null

function retryLater(): void {
  if (retry) return
  retry = setTimeout(() => {
    retry = null
    schedule()
  }, RETRY_MS)
}

/** Sends what the meters on screen need, once: `lastSent` moves only when the socket took it, so a failure is tried again. */
async function sync(): Promise<void> {
  const next = wanted()
  const key = JSON.stringify(next)
  const sender = send
  if (!sender || key === lastSent) return
  let ticket: string | undefined
  if (!granted && next.sets.length > 0) {
    try {
      ticket = (await mixingRequest<{ ticket: string }>('meters/ticket', {}))
        .ticket
    } catch (error) {
      logger.warn('Meters refused', String(error))
      retryLater()
      return
    }
  }
  const sent = await sender({
    type: 'mixing_meters',
    payload: { ...next, ticket },
  })
  if (sender !== send) return
  if (!sent) {
    retryLater()
    return
  }
  granted ||= ticket !== undefined
  lastSent = key
}

const schedule = () => {
  queue = queue.then(sync).catch((error) => {
    logger.warn('Meters could not be watched', String(error))
    retryLater()
  })
}

/** The socket to watch meters on; null while it is down (a new one needs a new ticket). */
export function setMeterSocket(next: Send | null): void {
  if (next === send) return
  send = next
  granted = false
  lastSent = ''
  schedule()
}

/**
 * A meter leaving is told to the server this much later: a panel that
 * remounts (the EQ of another strip) watches again before it, so the console
 * keeps streaming and its analyser just moves, with no gap (T-298).
 */
const LEAVE_MS = 300

/** A set of meters on screen now; returns what stops watching it. */
export function watchMeters(
  sets: MeterSet[],
  rtaSource: string | null,
): () => void {
  const key = Symbol('meters')
  demands.set(key, { sets, rtaSource, since: Date.now() })
  schedule()
  return () => {
    demands.delete(key)
    setTimeout(schedule, LEAVE_MS)
  }
}
