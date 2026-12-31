import type { ChildProcess } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { closeAfterUpdateNotices } from './close-after-update-notices'
import { killAndWait } from './kill-and-wait'
import { spawnTracked } from './spawn-tracked'
import { makeTempDir, removeTempDir } from './temp-dir'
import { answeredNo } from './usage-data'
import {
  NO_SOUND_CARDS_ENV,
  SERVER_PORT,
  SERVER_READY_LINE,
} from '../../playwright.config'

const APP_DIR = fileURLToPath(new URL('../../../..', import.meta.url))
const BOOT_TIMEOUT_MS = 240_000
const STOP_TIMEOUT_MS = 30_000

/**
 * A second server for a spec that must restart one, e.g. to prove data
 * survives the start-up migrations. It has its own data folder and port
 * (this worker's server port + 600, never 3000), so the suite's server is untouched.
 * Boot it, stop it, change its database, boot it again on the same folder.
 * A spec that needs two (two computers) gives the second offset 601.
 * It starts as an install that has made a link for the church network
 * before, so phones, screens and other computers reach it; `lanAccess:
 * false` starts it as a new install, on localhost until its first link
 * (T-286).
 */
export class ExtraServer {
  readonly port: number
  readonly baseURL: string

  private readonly lanAccess: boolean

  /**
   * The app folder it runs from: this checkout's, or a released version's
   * (releasedAppDir). Changed while it is stopped, the next start updates it.
   */
  appDir = APP_DIR

  constructor(
    portOffset: 600 | 601 = 600,
    { lanAccess = true }: { lanAccess?: boolean } = {},
  ) {
    this.lanAccess = lanAccess
    this.port = SERVER_PORT + portOffset
    this.baseURL = `http://localhost:${this.port}`
  }

  private folder: string | undefined

  /**
   * Its data folder, made on first use: a spec that builds its server when
   * the file loads makes no folder in the processes that only list its tests.
   */
  get dataDir(): string {
    this.folder ??= makeTempDir('church-hub-e2e-')
    return this.folder
  }

  get databasePath(): string {
    return join(this.dataDir, 'app.db')
  }

  /** The server's own record of it (service/lan-access/lanAccessFile.ts). */
  get lanAccessFile(): string {
    return join(this.dataDir, 'lan-access.json')
  }
  private process: ChildProcess | undefined
  private output = ''

  /** What the server has printed since its last start. */
  get log(): string {
    return this.output
  }

  /** The running server's process id, e.g. to sample its memory. */
  get pid(): number | undefined {
    return this.process?.pid
  }

  /**
   * `env`: more environment for the server, e.g. a stand-in API's address.
   * `preload`: a module Bun loads before the server, e.g. a probe measuring it.
   */
  async start(
    env: Record<string, string> = {},
    { preload }: { preload?: string } = {},
  ): Promise<void> {
    if (this.port === 3000) throw new Error('port 3000 is the user dev server')
    extendTimeoutForBoot()
    if (this.lanAccess && !existsSync(this.lanAccessFile)) {
      writeFileSync(this.lanAccessFile, JSON.stringify({ on: true }))
    }
    const child = spawnTracked(
      process.platform === 'win32' ? 'bun.exe' : 'bun',
      [
        'run',
        ...(preload ? ['--preload', preload] : []),
        'apps/server/src/index.ts',
      ],
      {
        cwd: this.appDir,
        env: {
          ...process.env,
          ...NO_SOUND_CARDS_ENV,
          CHURCH_HUB_LISTEN_HOST: '127.0.0.1',
          NODE_ENV: 'production',
          CLIENT_DIST_PATH: 'apps/client/dist',
          CHURCH_HUB_DATA_DIR: this.dataDir,
          DATABASE_PATH: this.databasePath,
          // Not the checkout's, which every extra server would share.
          CHURCH_HUB_TEST_ANALYSIS_DIR: join(this.dataDir, 'mixing'),
          PORT: String(this.port),
          // Stopped the way the desktop shell stops it (see stop()).
          CHURCH_HUB_EXIT_WITH_PARENT: 'true',
          ...env,
        },
        stdio: ['pipe', 'pipe', 'pipe'],
      },
    )
    this.process = child
    this.output = ''
    await new Promise<void>((resolve, reject) => {
      // One that never gets ready is killed, so no boot outlives its spec.
      const fail = (why: string) => {
        clearTimeout(timer)
        void killAndWait([child]).then(() =>
          reject(
            new Error(`extra server ${why}:\n${this.output.slice(-2000)}`),
          ),
        )
      }
      const timer = setTimeout(() => fail('not ready in time'), BOOT_TIMEOUT_MS)
      const onData = (chunk: Buffer) => {
        this.output += chunk.toString()
        if (SERVER_READY_LINE.test(this.output)) {
          clearTimeout(timer)
          resolve()
        }
      }
      child.stdout?.on('data', onData)
      child.stderr?.on('data', onData)
      child.on('exit', (code) => fail(`exited (${code})`))
    })
  }

  /**
   * Asks the server to shut down as the desktop shell does when the app
   * quits (tauri/src/server.rs), and waits for it to exit: it ends its
   * streams and closes its rooms first. Never a signal: on Windows,
   * kill('SIGTERM') terminates the process at once, so nothing of that runs.
   * One that has not exited in time is killed and the stop fails, so a hung
   * shutdown shows and still leaves no server behind. `line`: what the shell
   * tells it, SIDECAR RESTART when the app comes right back.
   */
  async stop(line = 'SIDECAR SHUTDOWN'): Promise<void> {
    const child = this.process
    this.process = undefined
    if (!child || child.exitCode !== null || child.signalCode !== null) return
    const exited = new Promise((resolve) => child.once('exit', resolve))
    child.stdin?.end(`${line}\n`)
    let timer: ReturnType<typeof setTimeout> | undefined
    const timedOut = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), STOP_TIMEOUT_MS)
    })
    const outcome = await Promise.race([exited, timedOut])
    clearTimeout(timer)
    if (outcome !== 'timeout') return
    await killAndWait([child])
    throw new Error(
      `extra server did not exit within ${STOP_TIMEOUT_MS / 1000} s of ${line}; killed it:\n${this.output.slice(-2000)}`,
    )
  }

  /** Ends it at once with no chance to clean up: a crash, or the power cut. */
  async crash(): Promise<void> {
    const child = this.process
    this.process = undefined
    if (child) await killAndWait([child])
  }

  /**
   * A session signed in as the install's super admin (passwordless on
   * localhost). Like the suite's auth setup, it marks the first-run
   * onboarding done, so pages open straight instead of on the wizard, and
   * its storage state has answered no to usage data, so a browser opened
   * with it isn't asked (the question covers the bottom-right corner). On an
   * older version's data it closes what the update shows over every page,
   * unless `showsUpdate`.
   */
  async adminRequest({ showsUpdate = false } = {}): Promise<APIRequestContext> {
    const api = await playwrightRequest.newContext({
      baseURL: this.baseURL,
      storageState: answeredNo({ cookies: [], origins: [] }, this.baseURL),
    })
    const users = (await (await api.get('/api/auth/local-users')).json())
      .data as {
      id: number
      isSuperAdmin: boolean
    }[]
    const admin = users.find((u) => u.isSuperAdmin)
    expect(admin, 'a fresh install has a super admin').toBeTruthy()
    const login = await api.post('/api/auth/login', {
      data: { userId: admin!.id },
    })
    expect(login.ok()).toBe(true)
    const onboarding = await api.post('/api/settings/app_settings', {
      data: { key: 'onboarding_pending', value: 'false' },
    })
    expect(onboarding.ok()).toBe(true)
    if (!showsUpdate) await closeAfterUpdateNotices(api)
    return api
  }

  /** An agent on this computer, with the shared agent token. */
  async agentRequest(agent = 'codex'): Promise<APIRequestContext> {
    const admin = await this.adminRequest()
    const res = await admin.get('/api/mixing/agents/connection')
    expect(res.status(), await res.text()).toBe(200)
    const { token } = (await res.json()).data as { token: string }
    await admin.dispose()
    return playwrightRequest.newContext({
      baseURL: this.baseURL,
      extraHTTPHeaders: {
        Authorization: `Bearer ${token}`,
        'X-Church-Hub-Agent': agent,
      },
    })
  }

  /** A fresh install opens on its first-run onboarding; a page spec skips it. */
  async skipOnboarding(api: APIRequestContext): Promise<void> {
    const res = await api.post('/api/settings/app_settings', {
      data: { key: 'onboarding_pending', value: 'false' },
    })
    expect(res.ok()).toBe(true)
  }

  /** Stops it, then removes its data folder (Windows locks a running server's). */
  async dispose(): Promise<void> {
    try {
      await this.stop()
    } finally {
      if (this.folder) removeTempDir(this.folder)
      this.folder = undefined
    }
  }
}

/**
 * A boot runs every start-up migration, which takes over 30 s on a loaded
 * Windows runner: the test or hook (a beforeAll's own 30 s) starting the
 * server gets the boot's budget on top of the test's timeout, so no default
 * timeout cuts a boot short.
 */
function extendTimeoutForBoot() {
  const { timeout } = test.info()
  if (timeout > 0) test.setTimeout(timeout + BOOT_TIMEOUT_MS)
}
