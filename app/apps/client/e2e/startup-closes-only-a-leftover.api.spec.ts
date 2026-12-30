import { type ChildProcess, execFileSync } from 'node:child_process'
import { chmodSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { freePort } from './helpers/free-port'
import { killAndWait } from './helpers/kill-and-wait'
import { spawnTracked } from './helpers/spawn-tracked'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import en from '../src/i18n/locales/en/startup.json' with { type: 'json' }
import ro from '../src/i18n/locales/ro/startup.json' with { type: 'json' }

/**
 * A starting server whose port is taken closes only what is left of an
 * earlier Church Hub: its server, once the app that started it is gone
 * (T-099, CH-451). Never a program connected to the port (a browser with a
 * Church Hub screen, OBS), another program that listens on it, or the
 * server of a Church Hub still open: it says who has the port, and ends.
 */

const APP_ROOT = fileURLToPath(new URL('../../..', import.meta.url))
const EXE = process.platform === 'win32' ? '.exe' : ''
/** What the desktop app knows a taken port by (tauri/src/server.rs). */
const PORT_TAKEN = 98

let folder: string
let port: number
let children: ChildProcess[]

test.beforeEach(async () => {
  test.setTimeout(120_000)
  folder = makeTempDir('church-hub-port-')
  port = await freePort()
  children = []
})

test.afterEach(async () => {
  // The server's database is ~147 MB: never leave it behind.
  await killAndWait(children)
  removeTempDir(folder)
})

/** A program of this name, which runs the code it is given: bun's. */
function program(name: string): string {
  const path = join(folder, `${name}${EXE}`)
  const bun = execFileSync('bun', ['-p', 'process.execPath'], {
    encoding: 'utf8',
  }).trim()
  copyFileSync(bun, path)
  chmodSync(path, 0o755)
  return path
}

/** Runs `code` in `command`; resolves with the first line it prints: a pid. */
function start(command: string, code: string): Promise<number> {
  const child = spawnTracked(command, ['-e', code], {
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  children.push(child)
  return new Promise((resolve, reject) => {
    child.stdout?.once('data', (line) => {
      const pid = Number(line)
      if (pid) resolve(pid)
      else reject(new Error(`no pid: ${line}`))
    })
    child.once('exit', (exit) => reject(new Error(`exited with ${exit}`)))
  })
}

const holdsPort = () =>
  `Bun.listen({ hostname: '0.0.0.0', port: ${port}, socket: { data() {} } }); console.log(String(process.pid))`

const connectsToPort = () =>
  `const s = require('node:net').connect(${port}, '127.0.0.1', () => console.log(String(process.pid)))
   s.on('error', () => {}); setInterval(() => {}, 1 << 30)`

/** The desktop app, which runs its server and passes on its pid. */
const runsServer = (server: string) =>
  `require('node:child_process').spawn(${JSON.stringify(server)}, ['-e', ${JSON.stringify(holdsPort())}], { stdio: ['ignore', 'inherit', 'inherit'] })
   setInterval(() => {}, 1 << 30)`

function startServer() {
  const server = spawnTracked('bun', ['run', 'apps/server/src/index.ts'], {
    cwd: APP_ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_PATH: join(folder, 'app.db'),
      // Playwright has what it starts write in colour; the desktop app doesn't.
      FORCE_COLOR: '0',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  children.push(server)
  let said = ''
  const { promise: outcome, resolve } = Promise.withResolvers<
    number | null | 'started'
  >()
  server.once('exit', resolve)
  for (const stream of [server.stdout, server.stderr]) {
    stream?.on('data', (chunk) => {
      said += chunk
      if (said.includes('=== Server Ready')) resolve('started')
    })
  }
  return { outcome, said: () => said }
}

/** As a church that chose its language left its data. */
function saveLanguage(language: string) {
  const db = new DatabaseSync(join(folder, 'app.db'))
  db.exec('CREATE TABLE app_settings (key TEXT, value TEXT)')
  db.prepare("INSERT INTO app_settings VALUES ('language', ?)").run(language)
  db.close()
}

const isReady = async () => {
  const res = await fetch(`http://localhost:${port}/health`).catch(() => null)
  return res?.ok ? ((await res.json()) as { ready: boolean }).ready : false
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

test('closes the server a closed Church Hub left, not a program connected to it', async () => {
  const leftover = await start(program('church-hub-sidecar'), holdsPort())
  const connected = await start('bun', connectsToPort())
  startServer()
  await expect.poll(isReady, { timeout: 90_000, intervals: [500] }).toBe(true)
  expect(isAlive(leftover), 'the leftover server was closed').toBe(false)
  expect(isAlive(connected), 'the connected program was left alone').toBe(true)
})

for (const [language, texts] of Object.entries({ en, ro })) {
  test(`leaves another program on its port, and says which has it, in the app’s language (${language})`, async () => {
    saveLanguage(language)
    const other = await start(program('obs-studio'), holdsPort())
    const server = startServer()
    expect(await server.outcome).toBe(PORT_TAKEN)
    expect(isAlive(other), 'the other program was left alone').toBe(true)
    // In one line, which the desktop app shows as it is.
    expect(server.said().split(/\r?\n/)).toContain(
      texts.portTaken
        .replace('{{program}}', `obs-studio${EXE} (${other})`)
        .replace('{{port}}', String(port)),
    )
  })
}

test('leaves the server of a Church Hub that is still open', async () => {
  const running = await start(
    program('church-hub'),
    runsServer(program('church-hub-sidecar')),
  )
  const server = startServer()
  expect(await server.outcome).toBe(PORT_TAKEN)
  expect(isAlive(running), 'the open Church Hub was left alone').toBe(true)
  expect(server.said()).toContain('church-hub-sidecar')
})
