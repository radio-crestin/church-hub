import { spawn } from 'node:child_process'
import {
  createWriteStream,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { serveMovingBackgrounds } from './serveMovingBackgrounds'
import { SHELL_TOKEN } from '../../e2e/helpers/fake-web-page-app'
import { freePort } from '../../e2e/helpers/free-port'

const APP_DIR = join(import.meta.dirname, '../../../..')
const FAKE_AUDIO = join(
  import.meta.dirname,
  '../../e2e/helpers/fake-audio-server.ts',
)
const NO_SOUND_CARDS = join(
  import.meta.dirname,
  '../../e2e/fixtures/alsa-no-devices.conf',
)
const READY = /Server Ready/
const BOOT_TIMEOUT_MS = 120_000
/** Nothing listens there: a demo talks to no cloud and no GitHub. */
const NOWHERE = 'http://127.0.0.1:9'
/** The computer's microphones in the demo (audio-io's test cards): never this computer's own. */
const MICROPHONES = [
  {
    id: 'pulpit',
    name: 'USB Mic 1',
    inputs: 1,
    rate: 48_000,
    hz: 220,
    db: -14,
  },
  { id: 'choir', name: 'USB Mic 2', inputs: 2, rate: 48_000, hz: 330, db: -20 },
]

export interface DemoServer {
  url: string
  /** For the files a scene needs (its music), gone with the server. */
  filesDir: string
  stop: () => Promise<void>
}

/**
 * A Church Hub of its own to film: a new install with the bundled songs and
 * Bibles, on a free port, with nobody's data. `logFile` keeps what it says.
 */
export async function startDemoServer(logFile: string): Promise<DemoServer> {
  const dataDir = mkdtempSync(join(tmpdir(), 'church-hub-film-'))
  const filesDir = join(dataDir, 'files')
  mkdirSync(filesDir)
  const microphones = join(dataDir, 'sound-cards.json')
  writeFileSync(microphones, JSON.stringify(MICROPHONES))
  const port = await freePort()
  // Music plays without a sound, on a clock of its own.
  const audioPort = await freePort()
  const audio = spawn('bun', [FAKE_AUDIO, String(audioPort)], {
    stdio: 'ignore',
  })
  process.once('exit', () => audio.kill())
  const backgrounds = await serveMovingBackgrounds(await freePort())
  const server = spawn('bun', ['run', 'apps/server/src/index.ts'], {
    cwd: APP_DIR,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      CLIENT_DIST_PATH: 'apps/client/dist',
      DATABASE_PATH: join(dataDir, 'app.db'),
      CHURCH_HUB_DATA_DIR: dataDir,
      CHURCH_HUB_STREAMS_DIR: join(dataDir, 'streams'),
      CHURCH_HUB_USER_HOME: join(dataDir, 'home'),
      PORT: String(port),
      CHURCH_HUB_LISTEN_HOST: '127.0.0.1',
      CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
      CHURCH_HUB_SYNC_URL: NOWHERE,
      CHURCH_HUB_BACKEND_URL: NOWHERE,
      CHURCH_HUB_THEME_BACKGROUNDS_URL: backgrounds.url,
      CHURCH_HUB_TEST_FAKE_AUDIO: 'true',
      CHURCH_HUB_TEST_CARDS: microphones,
      ALSA_CONFIG_PATH: NO_SOUND_CARDS,
      PULSE_SERVER: 'unix:/no-sound-server',
      CHURCH_HUB_AUDIO_SERVER_PORT: String(audioPort),
      CHURCH_HUB_EXIT_WITH_PARENT: 'true',
      CHURCH_HUB_SHELL_TOKEN: SHELL_TOKEN,
      // A scene's web page is made up: nobody asks whether its site answers.
      CHURCH_HUB_TEST_WEB_PAGES: 'true',
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  const exited = new Promise<void>((resolve) =>
    server.once('exit', () => resolve()),
  )
  const stop = async () => {
    server.stdin.end('SIDECAR SHUTDOWN\n')
    const timer = setTimeout(() => server.kill('SIGKILL'), 15_000)
    await exited
    clearTimeout(timer)
    audio.kill()
    backgrounds.stop()
    rmSync(dataDir, { recursive: true, force: true })
  }

  const log = createWriteStream(logFile)
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`not ready in time, see ${logFile}`)),
        BOOT_TIMEOUT_MS,
      )
      let said = ''
      const listen = (chunk: Buffer) => {
        log.write(chunk)
        said = `${said.slice(-200)}${chunk}`
        if (!READY.test(said)) return
        clearTimeout(timer)
        resolve()
      }
      server.stdout.on('data', listen)
      server.stderr.on('data', listen)
      void exited.then(() => reject(new Error(`it exited, see ${logFile}`)))
    })
  } catch (error) {
    await stop()
    throw error
  }
  return { url: `http://127.0.0.1:${port}`, filesDir, stop }
}
