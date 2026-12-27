import dgram from 'node:dgram'
import type { AddressInfo } from 'node:net'
import {
  decodeOscMessage,
  encodeOscMessage,
  type OscArg,
  X32Driver,
} from '@church-hub/mixer-osc'
import { expect, test } from '@playwright/test'

/**
 * The X32's meters over real OSC (CH-271): a fake X32 on UDP answers the way
 * P. Maillot's protocol notes and X32 emulator say the console does. It
 * streams a bank only for a `/meters ,si <bank> <tf>` request, for 10 s, so
 * the driver must ask that way and renew; /meters/1 holds 32 inputs, then
 * the 32 gate and 32 compressor gain reductions; /meters/2 the buses,
 * matrices and main, then their compressors; /meters/15 the analyser's 100
 * bands as int16 dB × 256, two to a 32-bit word.
 */

/** A meter bank's blob: an int32 LE count, then float32 LE values. */
function floats(values: number[]): Buffer {
  const blob = Buffer.alloc(4 + values.length * 4)
  blob.writeInt32LE(values.length, 0)
  values.forEach((value, i) => blob.writeFloatLE(value, 4 + i * 4))
  return blob
}

/** The analyser's blob: 50 words, each two int16 LE bands in dB × 256. */
function rtaBlob(bands: number[]): Buffer {
  const blob = Buffer.alloc(4 + bands.length * 2)
  blob.writeInt32LE(bands.length / 2, 0)
  bands.forEach((db, i) => blob.writeInt16LE(Math.round(db * 256), 4 + i * 2))
  return blob
}

const fill = (count: number, value: number) =>
  Array.from({ length: count }, () => value)

const BANKS: Record<string, Buffer> = {
  // 32 channels, 8 aux ins, 8 FX returns, 16 buses, 6 matrices.
  '/meters/0': floats([...fill(48, 0.5), ...fill(22, 0.1)]),
  // 32 channel inputs, 32 gate and 32 compressor gains (1.0: no reduction).
  '/meters/1': floats([
    ...fill(32, 0.5),
    ...fill(32, 0.25),
    ...fill(32, 0.125),
  ]),
  // 16 buses, 6 matrices, main L and R, mono; then the compressors of the same.
  '/meters/2': floats([
    ...fill(16, 0.5),
    ...fill(6, 0.5),
    1,
    0.5,
    0.5,
    ...fill(16, 0.25),
    ...fill(6, 1),
    1,
    1,
  ]),
  '/meters/15': rtaBlob(Array.from({ length: 100 }, (_, i) => -i / 2)),
}

/** Every request the fake console took, and a way to close it. */
async function startFakeX32() {
  const socket = dgram.createSocket('udp4')
  const subscriptions: Array<{ args: OscArg[]; at: number }> = []
  const bare: string[] = []
  socket.on('message', (data, from) => {
    const message = decodeOscMessage(data)
    if (!message) return
    const reply = (address: string, args: OscArg[]) =>
      socket.send(encodeOscMessage(address, args), from.port, from.address)
    if (message.address === '/info') {
      reply('/info', ['V2.07', 'osc-server', 'X32', '4.06'])
    } else if (message.address === '/meters') {
      subscriptions.push({ args: message.args, at: Date.now() })
      const bank = String(message.args[0])
      if (BANKS[bank]) reply(bank, [BANKS[bank]])
    } else if (message.address.startsWith('/meters/')) {
      bare.push(message.address)
    }
  })
  await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve))
  return {
    port: (socket.address() as AddressInfo).port,
    subscriptions,
    bare,
    close: () => new Promise<void>((resolve) => socket.close(() => resolve())),
  }
}

const sample = (driver: X32Driver, label: string) =>
  driver.meterState.getChannel(label)?.db

test.describe('Mixing: X32 meters over OSC', () => {
  test('subscribes with /meters, renews, and reads each bank where the console puts it', async () => {
    const x32 = await startFakeX32()
    const driver = new X32Driver()
    try {
      await driver.connect({ ip: '127.0.0.1', port: x32.port })
      driver.startMonitoring(() => {})
      driver.startMeters()
      driver.startRta()

      await expect
        .poll(() => driver.meterState.getBank('/meters/2') !== undefined)
        .toBe(true)
      await expect.poll(() => driver.rtaState.getCurrent() !== null).toBe(true)

      // Asked as a subscription (bank, time factor), never polled bare.
      const banks = new Set(x32.subscriptions.map(({ args }) => args[0]))
      expect([...banks].sort()).toEqual([
        '/meters/0',
        '/meters/1',
        '/meters/15',
        '/meters/2',
      ])
      for (const { args } of x32.subscriptions) {
        expect(args).toEqual([expect.any(String), 1])
      }
      expect(x32.bare).toEqual([])

      // /meters/1: inputs first, then the gates, then the compressors.
      expect(sample(driver, 'gate/ch/01')).toBeCloseTo(-12.04, 1)
      expect(sample(driver, 'gate/ch/32')).toBeCloseTo(-12.04, 1)
      expect(sample(driver, 'comp/ch/01')).toBeCloseTo(-18.06, 1)
      // /meters/0: channels, aux ins and FX returns (its buses come from /meters/2).
      expect(sample(driver, 'ch/01')).toBeCloseTo(-6.02, 1)
      expect(sample(driver, 'fxrtn/08')).toBeCloseTo(-6.02, 1)
      // /meters/2: buses, matrices, the main, then their compressors.
      expect(sample(driver, 'bus/16')).toBeCloseTo(-6.02, 1)
      expect(sample(driver, 'mtx/06')).toBeCloseTo(-6.02, 1)
      expect(sample(driver, 'main/st/L')).toBeCloseTo(0, 1)
      expect(sample(driver, 'main/st/R')).toBeCloseTo(-6.02, 1)
      expect(sample(driver, 'comp/bus/01')).toBeCloseTo(-12.04, 1)
      expect(sample(driver, 'comp/main/st')).toBeCloseTo(0, 1)

      // /meters/15: 100 bands in dB.
      const bins = driver.rtaState.getCurrent()!.bins
      expect(bins).toHaveLength(100)
      expect(bins[0]).toBe(0)
      expect(bins[99]).toBeCloseTo(-49.5, 1)

      // A subscription lasts 10 s: the driver asks again before then, which is
      // what the limit of its own holds.
      const first = x32.subscriptions.length
      await expect
        .poll(() => x32.subscriptions.length, { timeout: 9_000 })
        .toBeGreaterThan(first)

      // Nobody watching: no more requests.
      driver.stopMeters()
      driver.stopRta()
      const stoppedAt = x32.subscriptions.length
      // Past the 7 s between two requests: one still running would ask by then.
      await new Promise((resolve) => setTimeout(resolve, 7500))
      expect(x32.subscriptions.length).toBe(stoppedAt)
    } finally {
      await driver.disconnect()
      await x32.close()
    }
  })
})
