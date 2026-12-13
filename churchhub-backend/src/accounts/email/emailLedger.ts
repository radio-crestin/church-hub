import { hashToken } from '../../sync/hashToken'
import { forgetExpiredCodes } from '../forgetExpiredCodes'
import type { SyncStore } from '../../sync/state/ChurchState'
import { openJson } from '../../sync/state/openJson'
import { sealJson } from '../../sync/state/sealJson'
import { SyncError } from '../../sync/SyncError'

const INFO = 'church-hub-email-ledger-v1'
/** A write that keeps losing the race to another gives up (503). */
const MAX_ATTEMPTS = 5
/** Codes one address gets a day, and how long it waits between two. */
export const CODES_PER_ADDRESS = 5
export const ADDRESS_WAIT_MS = 60_000
/** Codes asked from one network address a day (a church's Wi-Fi is many people). */
export const CODES_PER_IP = 20

const PREFIX = 'email-ledger/'

/**
 * One UTC day of sent email, sealed at `email-ledger/<YYYY-MM-DD>`, kept
 * only for that day: the next day's first code deletes it (forgetEarlierDays).
 */
interface Ledger {
  /** Emails sent: codes, and the alert. */
  sent: number
  alerted: boolean
  /** By hmac(email): codes sent, and when the last one was. */
  addresses: Record<string, { count: number; lastAt: number }>
  /** By hmac(IP): codes asked. */
  ips: Record<string, number>
}

/** Why a code isn't sent. */
export type CodeRefusal = 'daily_limit' | 'too_soon' | 'address_limit' | 'ip_limit'

/** A code's slot: refused, or taken; `alert` when it was the day's last code, so the one alert goes out too. */
export type CodeSlot = { refused: CodeRefusal } | { refused: null; alert: boolean }

const EMPTY: Ledger = { sent: 0, alerted: false, addresses: {}, ips: {} }

/**
 * Reads the day's ledger, lets `decide` change it, and writes it back only
 * if it changed, conditionally (the ETag it read), so two requests never
 * both take the last slot.
 */
async function updateDay<T>(store: SyncStore, day: string, decide: (ledger: Ledger) => T): Promise<T> {
  const key = `${PREFIX}${day}`
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const found = await store.states.get(key)
    const ledger = found ? await openJson<Ledger>(found.bytes, key, store.secret, INFO) : structuredClone(EMPTY)
    const before = JSON.stringify(ledger)
    const result = decide(ledger)
    if (JSON.stringify(ledger) === before) return result
    const written = await store.states.put(key, await sealJson(ledger, key, store.secret, INFO), {
      contentType: 'application/octet-stream',
      cacheControl: 'no-store',
      ...(found ? { ifMatch: found.etag } : { ifNoneMatch: '*' }),
    })
    if (written === null) continue
    if (!found) await forgetEarlierDays(store, key)
    return result
  }
  throw new SyncError(503, 'busy', 'Try again')
}

/**
 * A new day's first code: the ledgers of the days before `today` go (their
 * keys sort by date), and so do the codes nobody came back to use.
 */
async function forgetEarlierDays(store: SyncStore, today: string): Promise<void> {
  const earlier = (await store.states.list(PREFIX)).filter((key) => key < today)
  await Promise.all([...earlier.map((key) => store.states.delete(key)), forgetExpiredCodes(store)])
}

/** The UTC day a moment falls on, as the ledger names it. */
export const ledgerDay = (now: number): string => new Date(now).toISOString().slice(0, 10)

/**
 * Takes a slot for one sign-in code to `email`, asked from `ip`, in the
 * ledger of the day `now` falls on (UTC): at most `dailyLimit` emails a day
 * in all, the last one kept for the alert; 5 codes a day per address, a
 * minute apart; 20 per IP.
 */
export async function reserveCode(
  store: SyncStore,
  dailyLimit: number,
  request: { email: string; ip: string },
  now: number
): Promise<CodeSlot> {
  const [address, ip] = await Promise.all([
    hashToken(`email-ledger:${request.email}`, store.secret),
    hashToken(`email-ledger-ip:${request.ip}`, store.secret),
  ])
  return updateDay(store, ledgerDay(now), (ledger): CodeSlot => {
    const sent = ledger.addresses[address] ?? { count: 0, lastAt: 0 }
    if (ledger.sent >= dailyLimit - 1) return { refused: 'daily_limit' }
    if (now - sent.lastAt < ADDRESS_WAIT_MS) return { refused: 'too_soon' }
    if (sent.count >= CODES_PER_ADDRESS) return { refused: 'address_limit' }
    if ((ledger.ips[ip] ?? 0) >= CODES_PER_IP) return { refused: 'ip_limit' }
    ledger.sent += 1
    ledger.addresses[address] = { count: sent.count + 1, lastAt: now }
    ledger.ips[ip] = (ledger.ips[ip] ?? 0) + 1
    const alert = ledger.sent >= dailyLimit - 1 && !ledger.alerted
    if (alert) {
      ledger.alerted = true
      ledger.sent += 1
    }
    return { refused: null, alert }
  })
}
