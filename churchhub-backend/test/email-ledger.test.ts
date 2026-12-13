import { describe, expect, test } from 'bun:test'
import {
  ADDRESS_WAIT_MS,
  ADDRESS_WINDOW_MS,
  CODES_PER_ADDRESS,
  CODES_PER_ADDRESS_DAY,
  CODES_FROM_RESERVE,
  CODES_PER_IP,
  codeAllowance,
  reserveCode,
} from '../src/accounts/email/emailLedger'
import { networkOf } from '../src/accounts/email/networkOf'
import { reserveCodeTry } from '../src/accounts/email/reserveCodeTry'
import { memoryStore } from './helpers/memoryStore'

/**
 * The email ledger's limits over minutes and a day, which no e2e waits for,
 * and a code's tries under parallel guesses. Run with `bun test` from
 * churchhub-backend/.
 */
const NOON = Date.parse('2026-12-13T12:00:00Z')
const LIMIT = 100

describe('reserveCode', () => {
  test('the network address is checked first: past its 20 codes a day, even a new address is refused', async () => {
    const store = memoryStore()
    for (let index = 0; index < CODES_PER_IP; index++) {
      const slot = await reserveCode(store, LIMIT, { email: `a${index}@example.com`, ip: 'wifi', known: false }, NOON)
      expect(slot.refused).toBeNull()
    }
    const refused = await reserveCode(store, LIMIT, { email: 'new@example.com', ip: 'wifi', known: false }, NOON)
    expect(refused).toEqual({ refused: 'ip_limit' })
    const elsewhere = await reserveCode(store, LIMIT, { email: 'new@example.com', ip: 'home', known: false }, NOON)
    expect(elsewhere.refused).toBeNull()
  })

  test('IPv6 askers count by their /64: a new address in the same /64 is the same asker', async () => {
    expect(networkOf('2001:db8:1:2::7')).toBe(networkOf('2001:db8:1:2:ffff::1'))
    expect(networkOf('2001:db8:1:3::7')).not.toBe(networkOf('2001:db8:1:2::7'))
    expect(networkOf('::ffff:203.0.113.9')).toBe('203.0.113.9')
    const store = memoryStore()
    for (let index = 0; index < CODES_PER_IP; index++) {
      const ip = `2001:db8:1:2::${(index + 1).toString(16)}`
      expect((await reserveCode(store, LIMIT, { email: `v6.${index}@example.com`, ip, known: false }, NOON)).refused).toBeNull()
    }
    const sameNetwork = { email: 'v6.new@example.com', ip: '2001:db8:1:2:abcd::99', known: false }
    expect(await reserveCode(store, LIMIT, sameNetwork, NOON)).toEqual({ refused: 'ip_limit' })
    const otherNetwork = { email: 'v6.new@example.com', ip: '2001:db8:1:3::1', known: false }
    expect((await reserveCode(store, LIMIT, otherNetwork, NOON)).refused).toBeNull()
  })

  test('an address gets 5 codes in 15 minutes, a minute apart, then codes again: minutes, never the whole day', async () => {
    const store = memoryStore()
    const ask = (now: number, ip = `ip-${now}`) =>
      reserveCode(store, LIMIT, { email: 'person@example.com', ip, known: false }, now)
    for (let index = 0; index < CODES_PER_ADDRESS; index++) {
      expect((await ask(NOON + index * ADDRESS_WAIT_MS)).refused).toBeNull()
    }
    expect(await ask(NOON + CODES_PER_ADDRESS * ADDRESS_WAIT_MS)).toEqual({ refused: 'address_limit' })
    expect(await ask(NOON + (CODES_PER_ADDRESS - 1) * ADDRESS_WAIT_MS + 1000)).toEqual({ refused: 'too_soon' })
    expect((await ask(NOON + ADDRESS_WINDOW_MS)).refused).toBeNull()
  })

  test('an address gets 10 codes a day at most, however the 15-minute windows fall', async () => {
    const store = memoryStore()
    const ask = (now: number) =>
      reserveCode(store, LIMIT, { email: 'bombed@example.com', ip: `ip-${now}`, known: false }, now)
    const windows = Math.ceil(CODES_PER_ADDRESS_DAY / CODES_PER_ADDRESS)
    for (let window = 0; window < windows; window++) {
      for (let index = 0; index < CODES_PER_ADDRESS; index++) {
        const at = NOON - 6 * 60 * 60 * 1000 + window * ADDRESS_WINDOW_MS + index * ADDRESS_WAIT_MS
        expect((await ask(at)).refused).toBeNull()
      }
    }
    expect(await ask(NOON)).toEqual({ refused: 'address_daily_limit' })
  })

  test('a fifth of the day is kept for addresses a church knows; the alert goes when the rest is used up; past it, answered as sent, none sent', async () => {
    const store = memoryStore()
    const limit = 10
    const { anyone, known } = codeAllowance(limit)
    expect({ anyone, known }).toEqual({ anyone: 7, known: 9 })
    const ask = (name: string, isKnown: boolean) =>
      reserveCode(store, limit, { email: `${name}@example.com`, ip: name, known: isKnown }, NOON)
    const slots = []
    for (let index = 0; index < anyone; index++) slots.push(await ask(`stranger${index}`, false))
    expect(slots.map((slot) => slot.refused === null && slot.alert)).toEqual([
      ...Array(anyone - 1).fill(false),
      true,
    ])
    const unsent = { refused: null, send: false, alert: false }
    expect(await ask('one-more-stranger', false)).toEqual(unsent)
    expect(await ask('member', true)).toEqual({ refused: null, send: true, alert: false })
    expect(await ask('owner', true)).toEqual({ refused: null, send: true, alert: false })
    expect(await ask('third-known', true)).toEqual(unsent)
  })

  test('one known address takes 3 codes a day from the reserve at most, so it leaves the rest to others', async () => {
    const store = memoryStore()
    const limit = 20
    const { anyone, known } = codeAllowance(limit)
    expect(known - anyone).toBeGreaterThan(CODES_FROM_RESERVE)
    for (let index = 0; index < anyone; index++) {
      await reserveCode(store, limit, { email: `filler${index}@example.com`, ip: `filler${index}`, known: false }, NOON)
    }
    const ask = (email: string, minute: number) =>
      reserveCode(store, limit, { email, ip: `${email}-${minute}`, known: true }, NOON + minute * ADDRESS_WAIT_MS)
    const sends = []
    for (let minute = 0; minute <= CODES_FROM_RESERVE; minute++) sends.push((await ask('greedy@example.com', minute)).send)
    expect(sends).toEqual([...Array(CODES_FROM_RESERVE).fill(true), false])
    expect(await ask('another@example.com', 0)).toEqual({ refused: null, send: true, alert: false })
  })

  test('past the allowance a known and an unknown address get the same answers, request after request', async () => {
    const store = memoryStore()
    const limit = 10
    for (let index = 0; index < codeAllowance(limit).anyone; index++) {
      await reserveCode(store, limit, { email: `filler${index}@example.com`, ip: `filler${index}`, known: false }, NOON)
    }
    // As the person asking sees it: refused (why), or a code sent.
    const answers = async (email: string, known: boolean) => {
      const seen: string[] = []
      const moments = [0, 1000, 60_000, 120_000, 180_000, 240_000, 300_000, 301_000]
      for (const moment of moments) {
        const slot = await reserveCode(store, limit, { email, ip: `${email}-${moment}`, known }, NOON + moment)
        seen.push(slot.refused ?? 'sent')
      }
      return seen
    }
    const known = await answers('known@example.com', true)
    expect(known).toEqual(['sent', 'too_soon', 'sent', 'sent', 'sent', 'sent', 'address_limit', 'address_limit'])
    expect(await answers('stranger@example.com', false)).toEqual(known)
  })
})

describe('reserveCodeTry', () => {
  const tryAt = (store: ReturnType<typeof memoryStore>) =>
    reserveCodeTry(store, 'person@example.com', NOON).then(
      () => 'taken',
      (error: { body?: { code?: string } }) => error.body?.code ?? 'error'
    )

  test('parallel guesses never share a try: a code is checked 5 times at most', async () => {
    const store = memoryStore()
    let taken = 0
    for (let burst = 0; burst < 10 && taken < 5; burst++) {
      const answers = await Promise.all(Array.from({ length: 12 }, () => tryAt(store)))
      taken += answers.filter((answer) => answer === 'taken').length
      expect(answers.every((answer) => ['taken', 'busy', 'TOO_MANY_ATTEMPTS'].includes(answer))).toBe(true)
    }
    expect(taken).toBe(5)
    expect(await tryAt(store)).toBe('TOO_MANY_ATTEMPTS')
  })
})
