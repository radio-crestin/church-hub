import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { freePort } from './helpers/free-port'

/**
 * The server left alone does next to nothing (T-261):
 * - its log has the lines of its level and up: no debug lines without
 *   DEBUG=true, and the days older than a week are deleted;
 * - an OBS that is not there is tried again after ever longer waits (3 s,
 *   6 s, 12 s, ... up to 5 min), and at once when its settings are opened
 *   (GET /api/livestream/obs/status), if the last try is over 10 s old.
 * Its own server, so the OBS settings and the log level are its own.
 */

/** The servers' log folder when not in the desktop app (utils/paths.ts getLogsDir). */
const LOGS_DIR = fileURLToPath(new URL('../../../logs/', import.meta.url))

const day = (daysAgo: number) =>
  new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10)

/** A stand-in OBS that hangs up on every connection, noting when each came. */
async function refusingObs(): Promise<{
  port: number
  attempts: number[]
  server: Server
}> {
  const port = await freePort()
  const attempts: number[] = []
  const server = createServer((socket) => {
    attempts.push(Date.now())
    socket.destroy()
  })
  await new Promise<void>((resolve) =>
    server.listen(port, '127.0.0.1', resolve),
  )
  return { port, attempts, server }
}

test.describe.configure({ mode: 'serial' })

const server = new ExtraServer()
let api: APIRequestContext | undefined
const stale = join(LOGS_DIR, `tauri-${day(30)}.log`)
const recent = join(LOGS_DIR, `tauri-${day(3)}.log`)
let madeRecent = false

test.beforeAll(async () => {
  mkdirSync(LOGS_DIR, { recursive: true })
  writeFileSync(stale, 'a month-old line\n')
  if (!existsSync(recent)) {
    writeFileSync(recent, 'a line of three days ago\n')
    madeRecent = true
  }
  await server.start({ DEBUG: 'false' })
  api = await server.adminRequest()
})

test.afterAll(async () => {
  await api?.dispose()
  await server.dispose()
  rmSync(stale, { force: true })
  if (madeRecent) rmSync(recent, { force: true })
})

test('without DEBUG no debug line is logged, and logs older than a week go', async () => {
  // A socket opened and talked to logs debug lines (each message, the state sent to it)
  const socket = new WebSocket(`${server.baseURL.replace(/^http/, 'ws')}/ws`)
  await new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve()
    socket.onerror = () => reject(new Error('The socket did not open'))
  })
  socket.send(JSON.stringify({ type: 'ping' }))
  socket.send(JSON.stringify({ type: 'an-unknown-message' }))
  // What it would log about them is written by then.
  await new Promise((resolve) => setTimeout(resolve, 1_500))
  socket.close()

  expect(server.log).toContain('[websocket]')
  expect(server.log).not.toMatch(/\[DEBUG\]|:debug\]/)
  expect(existsSync(stale)).toBe(false)
  expect(existsSync(recent)).toBe(true)
})

test('a missing OBS is tried after ever longer waits, and at once from its settings', async () => {
  test.setTimeout(180_000)
  const obs = await refusingObs()
  try {
    const saved = await api!.put('/api/livestream/obs/config', {
      data: { host: '127.0.0.1', port: obs.port, autoConnect: true },
    })
    expect(saved.ok()).toBe(true)
    // The connection is made at start
    await api!.dispose()
    await server.stop()
    obs.attempts.length = 0
    await server.start({ DEBUG: 'false' })
    api = await server.adminRequest()

    // The first try, then 3 s, 6 s and 12 s later
    await expect
      .poll(() => obs.attempts.length, { timeout: 40_000, intervals: [500] })
      .toBeGreaterThanOrEqual(4)
    const gaps = obs.attempts
      .slice(1, 4)
      .map((at, i) => (at - (obs.attempts[i] as number)) / 1000)
    expect(gaps[0]).toBeGreaterThan(2)
    expect(gaps[0]).toBeLessThan(5)
    expect(gaps[1]).toBeGreaterThan(5)
    expect(gaps[1]).toBeLessThan(8)
    expect(gaps[2]).toBeGreaterThan(11)
    expect(gaps[2]).toBeLessThan(14)

    // The next is 24 s off; opening the OBS settings 11 s on tries at once
    const tried = obs.attempts.length
    await new Promise((resolve) => setTimeout(resolve, 11_000))
    expect(obs.attempts.length).toBe(tried)
    const opened = Date.now()
    expect((await api!.get('/api/livestream/obs/status')).ok()).toBe(true)
    await expect
      .poll(() => obs.attempts.length, { timeout: 3_000 })
      .toBe(tried + 1)
    expect((obs.attempts.at(-1) as number) - opened).toBeLessThan(2_000)

    // ...but not again right after
    expect((await api!.get('/api/livestream/obs/status')).ok()).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 1_500))
    expect(obs.attempts.length).toBe(tried + 1)
  } finally {
    obs.server.close()
  }
})
