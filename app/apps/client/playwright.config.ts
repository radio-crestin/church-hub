import { setDefaultResultOrder } from 'node:dns'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

import { e2eWorkers, WORKERS_DECIDED } from './e2e/helpers/e2e-workers'
import { nameE2eRunDir } from './e2e/helpers/run-dir'
import { PORT_OFFSETS, PORTS_PER_SERVER } from './e2e/helpers/server-ports'
import { testPort } from './e2e/helpers/test-port'

// Resolve `localhost` to 127.0.0.1 (the server binds IPv4 0.0.0.0; Node ≥17
// would otherwise try ::1 first and fail). We must use the literal hostname
// `localhost` — NOT 127.0.0.1 — because the session cookie is `Secure`
// (see buildAuthCookie in apps/server/src/index.ts) and Playwright's request
// fixture only treats the hostname `localhost` as a secure context: a Secure
// cookie is stored but never sent to http://127.0.0.1, which downgrades every
// test to the read-only localhost role and 403s all writes.
setDefaultResultOrder('ipv4first')

const ROOT_DIR = dirname(fileURLToPath(import.meta.url))

/**
 * One test server per worker (T-xxx "fast e2e"). The server holds ONE global
 * presentation state broadcast to every client, so two specs presenting
 * content on the same server stomp on each other. Giving every worker its own
 * server, database and ports isolates that state, so the suite runs in
 * parallel. The count is what the cores in SF_TEST_WORKERS carry, else
 * E2E_WORKERS, else what the machine's idle CPUs carry (e2e-workers.ts);
 * `--workers` above it fails.
 * Fixed here once, so every worker process (which loads this file again,
 * under another load) counts the same servers.
 */
export const SERVER_COUNT = e2eWorkers()
process.env[WORKERS_DECIDED] = String(SERVER_COUNT)

// Headless Chromium on Linux gives no WebGL at all when DISPLAY names an X
// server it can't open (a remote session's, another user's): SwiftShader's
// ANGLE reaches for it first and gives up. A headless run needs no display;
// --headed and --debug keep it.
const HEADED =
  process.argv.includes('--headed') ||
  process.argv.includes('--debug') ||
  process.argv.includes('--ui')
const HEADLESS_BROWSER_ENV = HEADED
  ? undefined
  : { ...process.env, DISPLAY: undefined }

// Not 3000 (the installed app) nor 3001 (the dev server). A run that landed
// on the running app drove its real projector and database ("slides appear
// with nobody presenting", T-030). In a task's worktree it is the task's own
// port block (test-port.ts).
export const BASE_PORT = testPort()
process.env.TEST_PORT = String(BASE_PORT)

// Every server the suite starts (these, the specs' own, their children)
// keeps the data key sealing saved secrets in a file next to its database,
// never in the developer's keychain.
process.env.CHURCH_HUB_SECRET_STORE = 'file'

// Every temp folder the run makes goes in one folder of its own, which
// globalTeardown removes (e2e/helpers/run-dir.ts).
nameE2eRunDir()

/**
 * No sound cards for a server's audio process on Linux: a test never opens the
 * computer's own, and listing them loads PipeWire's ALSA plug-in, which can
 * hang a process for good (T-351).
 */
export const NO_SOUND_CARDS_ENV = {
  ALSA_CONFIG_PATH: join(ROOT_DIR, 'e2e/fixtures/alsa-no-devices.conf'),
  // Linux's sound server, which the audio process asks before ALSA.
  PULSE_SERVER: 'unix:/no-sound-server',
}

/**
 * Everything one worker's test server is reached by. Its files are named by
 * its port, so two runs of one checkout on other ports share no database.
 */
function testServer(index: number) {
  const port = BASE_PORT + index * PORTS_PER_SERVER
  return {
    port,
    baseURL: `http://localhost:${port}`,
    lanPort: port + PORT_OFFSETS.lan,
    fakeAudioPort: port + PORT_OFFSETS.fakeAudio,
    signalingRelayUrl: `http://127.0.0.1:${port + PORT_OFFSETS.signalingRelay}`,
    syncServicePort: port + PORT_OFFSETS.syncService,
    publicAppUrl: `http://127.0.0.1:${port + PORT_OFFSETS.publicApp}`,
    // Run tests against an isolated, freshly-seeded database so they neither
    // depend on nor mutate the developer's real dev DB (which may, for
    // example, have a password set on the super admin, breaking the login).
    databasePath: join(ROOT_DIR, `e2e/.test-data/server-${port}/app.db`),
    // Sound cards that aren't there, once a spec writes the file
    // (helpers/sound-cards.ts).
    soundCardsFile: join(
      ROOT_DIR,
      `e2e/.test-data/server-${port}/sound-cards.json`,
    ),
    // What OBS is called among the running programs, so that an OBS open on
    // the computer the tests run on isn't taken for a spec's.
    obsProcess: `obs-e2e-${port}${process.platform === 'win32' ? '.exe' : ''}`,
    // Each livestream's local files (HLS, subtitles, events), per server.
    streamsDir: join(ROOT_DIR, `e2e/.test-data/server-${port}/streams`),
    // The home folder files are exported to and found in (Documents,
    // Downloads, the Desktop), per server: a spec never writes into a real one.
    userHome: join(ROOT_DIR, `e2e/.test-data/server-${port}/home`),
    hostFxPluginsDir: join(ROOT_DIR, `e2e/.test-data/server-${port}/plugins`),
    // AI agents (mixing-agents-setup): the server looks for `claude` and
    // `codex` only in its `bin`, where specs put stand-ins, and reads and
    // writes the agents' configs here, never the developer's own.
    agentsDir: join(ROOT_DIR, `e2e/.test-data/server-${port}/agents`),
    // Shared signed-in session (super admin): globalSetup logs in once
    // per server and saves the cookie here, so `page` and `request` fixtures
    // are authenticated. WebKit gets its own cookie attributes.
    storageState: join(ROOT_DIR, `e2e/.auth/super-admin-${port}.json`),
    webkitStorageState: join(
      ROOT_DIR,
      `e2e/.auth/super-admin-webkit-${port}.json`,
    ),
  }
}

export const TEST_SERVERS = Array.from({ length: SERVER_COUNT }, (_, i) =>
  testServer(i),
)
for (const server of TEST_SERVERS) {
  // The test server frees its port on start (killProcessOnPort), so there it
  // would kill the installed app or the dev server.
  const ports = [server.port, server.lanPort, server.fakeAudioPort]
  if (ports.some((p) => p === 3000 || p === 3001)) {
    throw new Error(
      `TEST_PORT=${BASE_PORT} puts a test server on 3000/3001 (the installed app / dev server): pick another`,
    )
  }
}

/** This worker's server; the runner process (no worker) sees server 0. */
const WORKER_INDEX = Number(process.env.TEST_PARALLEL_INDEX ?? '0')
if (WORKER_INDEX >= SERVER_COUNT) {
  throw new Error(
    `worker ${WORKER_INDEX} has no test server: run with --workers ≤ ${SERVER_COUNT} or raise E2E_WORKERS`,
  )
}
const SERVER = testServer(WORKER_INDEX)

export const SERVER_PORT = SERVER.port
export const TEST_DB_PATH = SERVER.databasePath
/** Where a spec writes the sound cards this worker's server finds (helpers/sound-cards.ts). */
export const TEST_SOUND_CARDS_FILE = SERVER.soundCardsFile
/** What this worker's server takes for OBS among the running programs (helpers/obs-program.ts). */
export const TEST_OBS_PROCESS = SERVER.obsProcess
/** Where this worker's server keeps each livestream's local files. */
export const TEST_STREAMS_DIR = SERVER.streamsDir
/** This worker's server's stand-in home folder (its Documents, Downloads, Desktop). */
export const TEST_USER_HOME = SERVER.userHome
export const TEST_LAN_PORT = String(SERVER.lanPort)
/** Where this worker's server finds agents' programs (`bin`) and keeps their configs. */
export const TEST_AGENTS_DIR = SERVER.agentsDir
/**
 * Where the test server looks for the desktop app's audio server: the music
 * spec starts a stand-in there, so music really "plays" (fake-audio-server.ts).
 */
export const FAKE_AUDIO_PORT = SERVER.fakeAudioPort
export const SERVER_BASE_URL = SERVER.baseURL
/** Where the test server finds the signaling relay (signaling-relay.ts). */
export const SIGNALING_RELAY_URL = SERVER.signalingRelayUrl

/** Where the cloud sync spec runs churchhub-backend's sync service. */
export const SYNC_SERVICE_PORT = SERVER.syncServicePort

/** Where the join spec serves the public web app; join links point there. */
export const PUBLIC_APP_URL = SERVER.publicAppUrl

/**
 * The line the server prints once the real server is bound and boot is done
 * (`=== Server Ready` in apps/server/src/index.ts). The run starts on it.
 */
export const SERVER_READY_LINE = /\[startup\] === Server Ready/

// Serve the built client from the test server. CI builds it in its own step;
// locally it is built here, only when its sources changed since the last
// build (scripts/ensure-client-build.ts). Never `dev:web`: it frees port 3000 first, which
// kills the desktop app or the dev server running there.
const isCI = !!process.env.CI
// No shell syntax beyond `&&` (cmd.exe has it too): the suite runs on
// macOS, Windows and Linux before every release. Env and cwd go through
// webServer's own options.
const serveBuiltClient = 'bun run apps/server/src/index.ts'
const buildClient = 'bun apps/client/scripts/ensure-client-build.ts'

/**
 * Specs that drive only the API or a script: they never open a page, so their
 * project carries no browser settings and starts no browser.
 */
const API_SPECS = /\.api\.spec\.ts$/

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  // Files are spread over the workers; a file's tests run in order on one
  // worker, against that worker's own server (see SERVER_COUNT).
  fullyParallel: false,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: SERVER_COUNT,
  // On CI the JSON report also gives each spec file's time, which
  // scripts/e2e-durations.ts turns into the shards' split.
  reporter: isCI
    ? [['github'], ['json', { outputFile: 'e2e-report.json' }]]
    : 'html',
  // How long a test, and each thing it waits for, may take before it counts
  // as stuck. Never a measure of speed: beside other work on the machine the
  // app alone can need more than Playwright's own 5 s to open. What must be
  // fast is timed by its own specs (TIMED_SPECS in scripts/full-run/timedSpecs.ts,
  // instant-pages).
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: SERVER.baseURL,
    storageState: SERVER.storageState,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'api',
      testMatch: API_SPECS,
    },
    {
      name: 'chromium',
      testIgnore: API_SPECS,
      use: {
        ...devices['Desktop Chrome'],
        storageState: SERVER.storageState,
        // The server's LAN stand-in, by a name the app doesn't take for
        // localhost (e2e/helpers/lan-address.ts).
        // Only the Rooms spec draws in WebGL with SwiftShader
        // (mixing-rooms-ui.spec.ts): set here, every page was composited in
        // software, and on Windows CI the GPU process took cores from the
        // app and the server.
        launchOptions: {
          env: HEADLESS_BROWSER_ENV,
          args: [`--host-resolver-rules=MAP church-hub-lan.test 127.0.0.1`],
        },
      },
    },
    // The macOS desktop app draws with WebKit, which has laid the previews out
    // differently from Chromium before (a preview box taller than its frame,
    // cutting the lyrics off). The specs that hold the previews to the
    // projection run there too, and so does the app's one Select (WebKit drew
    // an unstyled <select> short), whose list and phone sheet it must draw.
    // The song export makes its PDF in the page, so it runs there too. The
    // Linux app draws with WebKit as well: what it gets wrong only there
    // (linux-web-view).
    {
      name: 'webkit',
      testMatch:
        /(preview-matches-projection|song-print-export|\/select|linux-web-view)\.spec\.ts/,
      use: {
        ...devices['Desktop Safari'],
        storageState: SERVER.webkitStorageState,
      },
    },
  ],
  // One server per worker, each on its own port and database. The first
  // also builds the client when not on CI (CI builds it in its own step).
  webServer: TEST_SERVERS.map((server, index) => ({
    command:
      index === 0 && !isCI
        ? `${buildClient} && ${serveBuiltClient}`
        : serveBuiltClient,
    cwd: join(ROOT_DIR, '../..'),
    env: {
      ...NO_SOUND_CARDS_ENV,
      CHURCH_HUB_TEST_CARDS: server.soundCardsFile,
      CHURCH_HUB_TEST_OBS_PROCESS: server.obsProcess,
      NODE_ENV: 'production',
      CLIENT_DIST_PATH: 'apps/client/dist',
      DATABASE_PATH: server.databasePath,
      CHURCH_HUB_STREAMS_DIR: server.streamsDir,
      CHURCH_HUB_USER_HOME: server.userHome,
      // Plug-ins installed from the app (Host FX): each server its own folder.
      CHURCH_HUB_HOSTFX_PLUGINS_DIR: server.hostFxPluginsDir,
      PORT: String(server.port),
      // Web pages on the screens: specs stand in for the desktop app, and for
      // the sites (`.test` names lead nowhere).
      CHURCH_HUB_SHELL_TOKEN: 'e2e-shell-token',
      CHURCH_HUB_TEST_WEB_PAGES: 'true',
      // Loopback only: a test server opens no LAN port, so Windows raises no
      // firewall prompt (T-193). LAN specs use the stand-in port instead.
      CHURCH_HUB_LISTEN_HOST: '127.0.0.1',
      CHURCH_HUB_TEST_LAN_PORT: String(server.lanPort),
      // Song-source specs share links from a stand-in S3 on 127.0.0.1;
      // every other private address stays refused.
      CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
      // Tests start the song-source checks they need (no network at start).
      CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
      CHURCH_HUB_AUDIO_SERVER_PORT: String(server.fakeAudioPort),
      CHURCH_HUB_SIGNALING_URL: server.signalingRelayUrl,
      // Cloud sync goes to the spec's own sync service (cloud-owner,
      // app-join-by-invite), never the church's real one, and its join links open
      // the spec's public app.
      CHURCH_HUB_SYNC_URL: `http://127.0.0.1:${server.syncServicePort}`,
      // The one backend base URL (cloud backup reads it): the spec's own
      // backend, never a real one.
      CHURCH_HUB_BACKEND_URL: `http://127.0.0.1:${server.syncServicePort}`,
      CHURCH_HUB_PUBLIC_APP_URL: server.publicAppUrl,
      // A cloud backup compares songs with no public source here (offline).
      CHURCH_HUB_BACKUP_PUBLIC_SOURCES: '',
      // Mixing specs write as automation or the assistant
      // (POST /api/mixing/test/apply-tracked).
      CHURCH_HUB_TEST_MIXING_HOOKS: 'true',
      // Host FX runs on an in-process fake audio engine: slots kept, a fixed
      // latency ping, no daemon binary or sound card.
      CHURCH_HUB_TEST_FAKE_AUDIO: 'true',
      // AI agents' programs are looked for only here, their configs kept
      // beside them (the agents' own variables).
      CHURCH_HUB_TEST_AGENT_BIN_DIR: join(server.agentsDir, 'bin'),
      // The agents' Python and workspaces, beside this server's database
      // (where its recordings are), never the developer's data folder.
      CHURCH_HUB_TEST_ANALYSIS_DIR: join(
        dirname(server.databasePath),
        'mixing',
      ),
      CODEX_HOME: join(server.agentsDir, 'codex'),
      CLAUDE_CONFIG_DIR: join(server.agentsDir, 'claude'),
    },
    // Ready when OUR server says so, not when an HTTP probe of the URL
    // answers: Playwright's probe (and its "port already used" pre-check) has
    // no socket timeout, so one request that never gets an answer stalled the
    // whole start for the full timeout while the server was long ready (T-056).
    // Whatever else held the port is gone by then: the server frees its port
    // before binding, so the suite never drives a server it did not start.
    wait: { stdout: SERVER_READY_LINE },
    reuseExistingServer: false,
    timeout: 180000,
    stdout: 'pipe' as const,
    stderr: 'pipe' as const,
  })),
})
