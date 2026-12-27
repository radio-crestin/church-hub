import { mkdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, type TestInfo, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { freePort } from './helpers/free-port'
import { answerOf } from './helpers/heavy-work/answer-of'
import { runningJobs } from './helpers/heavy-work/break-job'
import { readRow } from './helpers/heavy-work/read-row'
import { spawnTracked } from './helpers/spawn-tracked'

/**
 * T-149: after a SIGTERM to the desktop shell, the sidecar lived on
 * (reparented to launchd on macOS) and kept holding its port, so the next
 * launch found it taken. Only a normal quit stopped it.
 *
 * The shell starts the sidecar the way tauri-plugin-shell does: its stdin is
 * a pipe the shell holds, and CHURCH_HUB_EXIT_WITH_PARENT is set. Here a
 * stand-in shell starts the server that way and is then killed: the server
 * must stop and free its port.
 */

const APP_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

/**
 * Whether the process still runs. On Linux a process that exited but was
 * never reaped (a zombie) has stopped too: an orphan is reaped by PID 1, and
 * where PID 1 does not reap (a sandbox or container without an init) it stays
 * a zombie that `kill(pid, 0)` still finds (T-209).
 */
function isAlive(pid: number): boolean {
  if (process.platform === 'linux') {
    let stat: string
    try {
      stat = readFileSync(`/proc/${pid}/stat`, 'utf8')
    } catch {
      return false // reaped
    }
    // The state follows the command name, which is in parentheses.
    return stat[stat.lastIndexOf(')') + 2] !== 'Z'
  }
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Starts the server with a piped stdin, prints its pid, then waits forever.
 * Detached: on Windows, Bun otherwise puts the child in a job that ends with
 * its parent, which Tauri's shell does not do.
 */
const STAND_IN_SHELL = `
const { spawn } = require('node:child_process')
const server = spawn('bun', ['apps/server/src/index.ts'], {
  detached: true,
  stdio: ['pipe', 'ignore', 'ignore'],
  env: { ...process.env, CHURCH_HUB_EXIT_WITH_PARENT: 'true' },
})
console.log('SERVER_PID=' + server.pid)
setInterval(() => {}, 1 << 30)
`

/** The server's /health: null while nothing answers on the port. */
async function health(url: string): Promise<{ ready: boolean } | null> {
  const res = await fetch(`${url}/health`).catch(() => null)
  return res?.ok ? ((await res.json()) as { ready: boolean }) : null
}

/**
 * Starts the server from a stand-in shell, kills the shell once the server
 * is `killWhen` (still booting, or ready), and requires the server to stop
 * and free its port.
 */
async function killShellWhen(
  killWhen: 'booting' | 'ready',
  testInfo: TestInfo,
) {
  const dataDir = testInfo.outputPath('sidecar-data')
  mkdirSync(dataDir, { recursive: true })
  const port = await freePort()
  const shell = spawnTracked('bun', ['-e', STAND_IN_SHELL], {
    cwd: APP_ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_PATH: join(dataDir, 'app.db'),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  // Read until the pid line: the first chunk may hold other output.
  const serverPid = await new Promise<number>((resolve, reject) => {
    let out = ''
    shell.stdout?.on('data', (chunk) => {
      out += String(chunk)
      const match = out.match(/SERVER_PID=(\d+)/)
      if (match) resolve(Number(match[1]))
    })
    shell.once('exit', () =>
      reject(new Error(`the stand-in shell exited: ${out}`)),
    )
  })
  expect(isAlive(serverPid)).toBe(true)

  try {
    const url = `http://localhost:${port}`
    // The boot server answers /health with ready: false while a first boot
    // migrates and seeds the database, then the real server takes over.
    await expect
      .poll(async () => (await health(url))?.ready, {
        timeout: 90_000,
        intervals: [100],
      })
      .toBe(killWhen === 'ready')

    shell.kill('SIGTERM')

    // As long as the real shell waits before it kills it (tauri/src/server.rs)
    await expect
      .poll(() => isAlive(serverPid), { timeout: 15_000, intervals: [250] })
      .toBe(false)
    expect(await health(url)).toBeNull()
  } finally {
    if (isAlive(serverPid)) process.kill(serverPid, 'SIGKILL')
    shell.kill('SIGKILL')
    // The server's database is ~150 MB: never leave it behind.
    rmSync(dataDir, { recursive: true, force: true, maxRetries: 10 })
  }
}

test('killing the desktop shell stops the sidecar and frees its port, booting or ready (T-149)', async ({}, testInfo) => {
  test.setTimeout(300_000)
  await test.step('while the sidecar boots', () =>
    killShellWhen('booting', testInfo))
  await test.step('once the sidecar is ready', () =>
    killShellWhen('ready', testInfo))
})

/**
 * CH-349: what a service saved waits in the database's journal (its -wal
 * file). Copying it into the database took the disk over 20 s on a busy
 * computer, with the app's quit or update waiting for it.
 */
test('the app closes without copying a large journal first, and nothing saved is lost', async () => {
  const VERSES = 20_000
  const server = new ExtraServer()
  const journalBytes = () => statSync(`${server.databasePath}-wal`).size
  try {
    await server.start()
    const api = await server.adminRequest()
    const song = {
      title: 'E2E Closing Song',
      slides: [{ content: '<p>Slava</p>', sortOrder: 0 }],
    }
    const { id: songId } = await answerOf<{ id: number }>(
      await api.post('/api/songs', { data: song }),
    )
    // With a slide on the screens, nothing copies the journal by itself.
    await answerOf(
      await api.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      }),
    )
    await expect
      .poll(async () => (await runningJobs(api)).map(({ job }) => job))
      .not.toContain('database-checkpoint')
    const verses = Array.from(
      { length: VERSES },
      (_, i) =>
        `<verse number="${i + 1}">${'Slava Domnului '.repeat(20)}</verse>`,
    ).join('')
    await answerOf(
      await api.post('/api/bible/translations', {
        data: {
          name: 'E2E Closing',
          abbreviation: 'E2EC',
          language: 'ro',
          xmlContent: `<bible translation="E2E Closing"><testament name="Old"><book number="1"><chapter number="1">${verses}</chapter></book></testament></bible>`,
        },
        timeout: 90_000,
      }),
    )
    const before = journalBytes()
    expect(before).toBeGreaterThan(4 * 1024 * 1024)
    await api.dispose()

    await server.stop()
    expect(journalBytes(), 'left for the next start').toBeGreaterThanOrEqual(
      before,
    )

    await server.start()
    const saved = readRow<{ verses: number; songs: number }>(
      server.databasePath,
      `SELECT (SELECT count(*) FROM bible_verses WHERE translation_id =
                (SELECT id FROM bible_translations WHERE name = 'E2E Closing')) AS verses,
              (SELECT count(*) FROM songs WHERE title = 'E2E Closing Song') AS songs`,
    )
    expect(saved).toEqual({ verses: VERSES, songs: 1 })
  } finally {
    await server.dispose()
  }
})
