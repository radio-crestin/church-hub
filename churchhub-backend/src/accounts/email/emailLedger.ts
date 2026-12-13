import { hashToken } from '../../sync/hashToken'
import { networkOf } from './networkOf'
import { forgetExpiredCodes } from '../forgetExpiredCodes'
import type { SyncStore } from '../../sync/state/ChurchState'
import { openJson } from '../../sync/state/openJson'
import { sealJson } from '../../sync/state/sealJson'
import { SyncError } from '../../sync/SyncError'

const INFO = 'church-hub-email-ledger-v1'
/** A write that keeps losing the race to another gives up (503). */
const MAX_ATTEMPTS = 5
/** Codes one address gets in a window of minutes, in a day, and how long it waits between two. */
export const CODES_PER_ADDRESS = 5
export const ADDRESS_WINDOW_MS = 15 * 60_000
export const CODES_PER_ADDRESS_DAY = 10
/** Codes one known address may take a day from the share kept for known addresses, so two can't drain it. */
export const CODES_FROM_RESERVE = 3
export const ADDRESS_WAIT_MS = 60_000
/** Codes asked from one network address a day (a church's Wi-Fi is many people). */
export const CODES_PER_IP = 20

const PREFIX = 'email-ledger/'

/**
 * One UTC day of sent email, sealed at `email-ledger/<YYYY-MM-DD>`, kept
 * only for that day: the next day's first code deletes it (forgetEarlierDays).
 */
interface Ledger {
  /** Codes sent (an answer past the allowance sends none, so isn't counted). */
  codes: number
  /** Whether the day's one alert went out (an email too). */
  alerted: boolean
  /**
   * By hmac(email): codes answered today (sent or not), in the window that
   * began `since`, when the last one was, and how many it took from the reserve.
   */
  addresses: Record<string, { today: number; count: number; since: number; lastAt: number; reserved: number }>
  /** By hmac(IP, an IPv6 one by its /64: networkOf): codes asked. */
  ips: Record<string, number>
}

/** Why a code request is refused. */
export type CodeRefusal = 'too_soon' | 'address_limit' | 'address_daily_limit' | 'ip_limit'

/**
 * A code request's answer: refused, or answered as sent. `send`: a code
 * goes out (false past the address's allowance of the day: answered the
 * same, none sent). `alert`: it filled what anyone may take, so the one
 * alert goes out too.
 */
export type CodeSlot = { refused: CodeRefusal } | { refused: null; send: boolean; alert: boolean }

const EMPTY: Ledger = { codes: 0, alerted: false, addresses: {}, ips: {} }

/**
 * The day's codes out of `dailyLimit` emails: the last email is the alert;
 * a fifth of them is kept for addresses a church already knows, so a flood
 * of unknown addresses never locks out the people already signed up.
 */
export function codeAllowance(dailyLimit: number): { anyone: number; known: number } {
  const known = dailyLimit - 1
  return { anyone: known - Math.ceil(dailyLimit / 5), known }
}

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
 * ledger of the day `now` falls on (UTC), checking the network address
 * first: 20 codes a day per IP; 10 a day per address, 5 in 15 minutes, a
 * minute apart; then the day's allowance (codeAllowance), the reserve only
 * for a `known` address, 3 codes of it a day each. Past it the request is
 * answered as sent and none is, yet the address and the IP are counted exactly as for a code sent,
 * so the next answers are the same for a known and an unknown address.
 */
export async function reserveCode(
  store: SyncStore,
  dailyLimit: number,
  request: { email: string; ip: string; known: boolean },
  now: number
): Promise<CodeSlot> {
  const [address, ip] = await Promise.all([
    hashToken(`email-ledger:${request.email}`, store.secret),
    hashToken(`email-ledger-ip:${networkOf(request.ip)}`, store.secret),
  ])
  const allowance = codeAllowance(dailyLimit)
  return updateDay(store, ledgerDay(now), (ledger): CodeSlot => {
    if ((ledger.ips[ip] ?? 0) >= CODES_PER_IP) return { refused: 'ip_limit' }
    const last = ledger.addresses[address]
    if (last && now - last.lastAt < ADDRESS_WAIT_MS) return { refused: 'too_soon' }
    const today = last?.today ?? 0
    if (today >= CODES_PER_ADDRESS_DAY) return { refused: 'address_daily_limit' }
    const window = last && now - last.since < ADDRESS_WINDOW_MS ? last : { count: 0, since: now }
    if (window.count >= CODES_PER_ADDRESS) return { refused: 'address_limit' }
    const entry = { today: today + 1, count: window.count + 1, since: window.since, lastAt: now, reserved: last?.reserved ?? 0 }
    ledger.addresses[address] = entry
    ledger.ips[ip] = (ledger.ips[ip] ?? 0) + 1
    const fromReserve = ledger.codes >= allowance.anyone
    const mayTake =
      !fromReserve || (request.known && ledger.codes < allowance.known && entry.reserved < CODES_FROM_RESERVE)
    if (!mayTake) return { refused: null, send: false, alert: false }
    if (fromReserve) entry.reserved += 1
    ledger.codes += 1
    const alert = ledger.codes >= allowance.anyone && !ledger.alerted
    if (alert) ledger.alerted = true
    return { refused: null, send: true, alert }
  })
}
