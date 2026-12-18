import { type ChildProcess, execFileSync, spawn } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { freePort } from './helpers/free-port'
import { killAndWait } from './helpers/kill-and-wait'
import { processStart } from './helpers/process-start'
import { reapStaleRunDirs } from './helpers/reap-stale-run-dirs'
import { e2eRunDir, RUN_DIR_PREFIX } from './helpers/run-dir'
import {
  spawnTracked,
  type TrackedProcessRecord,
  trackedProcessesDir,
} from './helpers/spawn-tracked'
import { removeTempDir } from './helpers/temp-dir'
import { BASE_PORT } from '../playwright.config'

/**
 * A process a spec starts never outlives the run (T-330): the sync service
 * of a beforeAll that timed out while it booted kept TEST_PORT+4, and every
 * later run failed with "Is port … in use?". spawnTracked records it the
 * moment it starts; a stop kills it with what it started, its worker's exit
 * kills it, and after a run killed outright the next run's globalSetup does.
 */

const SPAWN_TRACKED = fileURLToPath(
  new URL('./helpers/spawn-tracked.ts', import.meta.url),
)

/** Bun code: a server on `port` that starts a child of its own (a server's ffmpeg). */
function serverWithChild(port: number): string {
  return `
    const { spawn } = require('node:child_process')
    const child = spawn('bun', ['-e', 'setInterval(() => {}, 1 << 30)'], { stdio: 'ignore' })
    Bun.serve({ hostname: '127.0.0.1', port: ${port}, fetch: () => new Response('ok') })
    console.log('CHILD=' + child.pid)
  `
}

/**
 * A stand-in for a Playwright worker of the run in `runDir`: it starts the
 * server with spawnTracked, prints its pid, and exits when told to.
 */
function startWorker(runDir: string, port: number): ChildProcess {
  const code = `
    import { spawnTracked } from ${JSON.stringify(SPAWN_TRACKED)}
    const server = spawnTracked('bun', ['-e', ${JSON.stringify(serverWithChild(port))}], { stdio: 'ignore' })
    console.log('SERVER=' + server.pid)
    process.stdin.on('data', () => process.exit(0))
  `
  return spawn('bun', ['-e', code], {
    env: { ...process.env, CHURCH_HUB_E2E_RUN_DIR: runDir },
    stdio: ['pipe', 'pipe', 'inherit'],
  })
}

/** The number the process prints after `label=`. */
function printed(child: ChildProcess, label: string): Promise<number> {
  return new Promise((resolve, reject) => {
    let out = ''
    child.stdout?.on('data', (chunk) => {
      out += String(chunk)
      const match = out.match(new RegExp(`${label}=(\\d+)`))
      if (match) resolve(Number(match[1]))
    })
    child.once('exit', (code) =>
      reject(new Error(`exited (${code}) before ${label}: ${out}`)),
    )
  })
}

function listening(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect(port, '127.0.0.1')
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => resolve(false))
  })
}

/** Running, not a zombie waiting for its parent to reap it. */
function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
  } catch {
    return false
  }
  if (process.platform === 'win32') return true
  const state = execFileSync('ps', ['-o', 'stat=', '-p', String(pid)], {
    stdio: 'pipe',
    encoding: 'utf8',
  }).trim()
  return state !== '' && !state.startsWith('Z')
}

function records(runDir: string): TrackedProcessRecord[] {
  const dir = trackedProcessesDir(runDir)
  return readdirSync(dir).map((name) =>
    JSON.parse(readFileSync(join(dir, name), 'utf8')),
  )
}

test('a spawned process is recorded, and a stop kills it with what it started', async () => {
  const port = await freePort()
  const server = spawnTracked('bun', ['-e', serverWithChild(port)], {
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const child = await printed(server, 'CHILD')
  await expect.poll(() => listening(port)).toBe(true)
  expect(records(e2eRunDir())).toContainEqual(
    expect.objectContaining({ pid: server.pid, basePort: BASE_PORT }),
  )

  await killAndWait([server])

  expect(await listening(port)).toBe(false)
  await expect.poll(() => isAlive(child)).toBe(false)
  expect(records(e2eRunDir()).map((r) => r.pid)).not.toContain(server.pid)
})

test('a worker that exits kills what its specs started', async () => {
  const runDir = join(tmpdir(), `${RUN_DIR_PREFIX}${process.pid}-t330exit`)
  const port = await freePort()
  try {
    const worker = startWorker(runDir, port)
    const server = await printed(worker, 'SERVER')
    await expect.poll(() => listening(port)).toBe(true)

    const exited = new Promise((resolve) => worker.once('exit', resolve))
    worker.stdin?.end('exit\n')
    await exited

    await expect.poll(() => listening(port)).toBe(false)
    await expect.poll(() => isAlive(server)).toBe(false)
  } finally {
    removeTempDir(runDir)
  }
})

test('the next run kills what a killed run left on its port block, and nothing else', async () => {
  // A run whose runner is gone (no pid reaches 2^22 on Linux, nor this on
  // macOS and Windows), killed a minute ago: too recent to remove its folder.
  const runDir = join(tmpdir(), `${RUN_DIR_PREFIX}4000330-t330killed`)
  const port = await freePort()
  const others: ChildProcess[] = []
  try {
    const worker = startWorker(runDir, port)
    const server = await printed(worker, 'SERVER')
    await expect.poll(() => listening(port)).toBe(true)
    worker.kill('SIGKILL')
    await new Promise((resolve) => worker.once('exit', resolve))
    // Its exit handler never ran. (On Windows Bun ends its children with it.)
    if (process.platform !== 'win32') {
      expect(await listening(port)).toBe(true)
    }

    // Two processes it must leave alone: one of another port block, and one
    // that took the pid of a recorded process after it exited.
    const sleep = ['-e', 'setInterval(() => {}, 1 << 30)']
    const otherBlock = spawnTracked('bun', sleep, { stdio: 'ignore' })
    const reusedPid = spawnTracked('bun', sleep, { stdio: 'ignore' })
    others.push(otherBlock, reusedPid)
    const dir = trackedProcessesDir(runDir)
    mkdirSync(dir, { recursive: true })
    const record = (pid: number, fields: Partial<TrackedProcessRecord>) =>
      writeFileSync(
        join(dir, `${pid}.json`),
        JSON.stringify({
          pid,
          start: processStart(pid),
          basePort: BASE_PORT,
          command: 'bun -e sleep',
          ...fields,
        }),
      )
    record(otherBlock.pid!, { basePort: BASE_PORT + 1000 })
    record(reusedPid.pid!, { start: 'an earlier process' })

    reapStaleRunDirs()

    expect(await listening(port)).toBe(false)
    await expect.poll(() => isAlive(server)).toBe(false)
    expect(isAlive(otherBlock.pid!)).toBe(true)
    expect(isAlive(reusedPid.pid!)).toBe(true)
  } finally {
    await killAndWait(others)
    removeTempDir(runDir)
  }
})
