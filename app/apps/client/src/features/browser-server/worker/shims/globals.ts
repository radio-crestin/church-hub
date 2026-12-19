import { Buffer } from 'buffer'

/**
 * The globals the server's modules read when they load or run, in the
 * browser build: `process` (env, platform), Node's `Buffer` (some modules
 * make one as they load), `setImmediate` and the part of `Bun` the shared
 * code calls.
 * Imported first by the worker, before any server module.
 */
const scope = globalThis as unknown as Record<string, unknown>

scope.process ??= {
  // The database is opened by the worker (connection.ts); the server still
  // names a path for it (its id, its folder).
  env: { NODE_ENV: 'production', DATABASE_PATH: '/app.db' },
  platform: 'browser',
  versions: {},
  argv: [],
  pid: 0,
  cwd: () => '/',
  on: () => undefined,
  nextTick: (fn: () => void) => queueMicrotask(fn),
}

scope.Buffer ??= Buffer

/**
 * Node's setImmediate, which the server yields the event loop with
 * (`nextTurn`, a turn between chunks of work): a message to itself runs it
 * on the next task, without setTimeout's 4 ms clamp on a long loop.
 */
const immediates: (() => void)[] = []
const turns = new MessageChannel()
turns.port1.onmessage = () => immediates.shift()?.()
scope.setImmediate ??= (
  callback: (...args: unknown[]) => void,
  ...args: unknown[]
) => {
  immediates.push(() => callback(...args))
  turns.port2.postMessage(null)
}

const FNV_OFFSET = 0xcbf29ce484222325n
const FNV_PRIME = 0x100000001b3n
const MASK_64 = 0xffffffffffffffffn

/**
 * A stable 64-bit hash (FNV-1a), standing in for Bun.hash (wyhash): its
 * values only have to match within this browser's own database.
 */
function hash(input: string | Uint8Array): bigint {
  const bytes =
    typeof input === 'string' ? new TextEncoder().encode(input) : input
  let value = FNV_OFFSET
  for (const byte of bytes)
    value = ((value ^ BigInt(byte)) * FNV_PRIME) & MASK_64
  return value
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

/** Bun.hash.crc32: the zip format's CRC-32, which a song bundle is checked with. */
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

const notInBrowser = (name: string) => () => {
  throw new Error(`${name} needs the church PC`)
}

scope.Bun ??= {
  hash: Object.assign(hash, { crc32 }),
  // The browser collects its own garbage: Bun.gc's hint has nothing to do.
  gc: () => undefined,
  sleep: (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
  password: {
    hash: notInBrowser('Bun.password.hash'),
    verify: notInBrowser('Bun.password.verify'),
  },
}
