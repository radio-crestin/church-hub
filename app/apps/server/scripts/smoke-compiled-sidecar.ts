#!/usr/bin/env bun
/**
 * Release smoke check: `bun build --compile` must give a sidecar that boots
 * and serves the API (the v0.1.60 lesson: a sidecar that runs from source can
 * still die once compiled, e.g. a dependency's dynamic require dropped from
 * the bundle). Run before every release on macOS, Windows and Linux
 * (.github/workflows/test.yml, build-desktop.yml); ~30 s.
 *
 * The binary is laid out like the desktop bundle, under the product name
 * with its space (macOS: inside `Church Hub.app/Contents/MacOS/` with
 * resources in `Contents/Resources/`; Windows: in a `Church Hub` folder with
 * the resources next to it; Linux, as the .deb and AppImage: `usr/bin/` with
 * resources in `usr/lib/Church Hub/`; FFmpeg, the audio process and its
 * plug-in host next to the binary on every OS, as `externalBin`), it gets the resources
 * folder as the desktop shell passes it, and its database lives in a temp
 * folder, never in real app data.
 *
 *   bun scripts/smoke-compiled-sidecar.ts      (from app/apps/server)
 *
 * With `--app <Church Hub.app>` (macOS) it checks the sidecar a built bundle
 * ships instead of compiling one: a copy of the bundle, signatures kept, so a
 * signed build runs under the hardened runtime as the installed app does
 * (scripts/release/buildMacosSigned.ts runs it on every signed build).
 * SMOKE_PORT moves it off port 3098.
 *
 * On a GitHub-hosted Windows machine, and nowhere else, it also makes an
 * ordinary user and firewall rules, to see the sidecar read the firewall as
 * that user (smokeWindowsFirewall.ts), and removes them.
 *
 * Prints one line per check and exits 1 on the first failure.
 */
import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { type Subprocess, spawn } from 'bun'

import { MIDI_NATIVE_RESOURCE, midiPrebuildFile } from './midiPrebuildFile'
import { runWindowsPowerShell } from './runWindowsPowerShell'
import { setLinuxRunpath } from './setLinuxRunpath'
import { signMacBinary } from './signMacBinary'
import { smokeBackup } from './smokeBackup'
import { smokeMcpBridge } from './smokeMcpBridge'
import { smokeMidiSound } from './smokeMidiSound'
import { smokeTerminal } from './smokeTerminal'
import {
  canSmokeWindowsFirewall,
  smokeWindowsFirewall,
} from './smokeWindowsFirewall'
import { windowsMetadata } from './windowsMetadata'
import { Database } from 'bun:sqlite'
import {
  DEFAULT_BACKGROUND_MEDIA,
  DEFAULT_BACKGROUND_MEDIA_RESOURCE_DIR,
} from '../src/service/background-media/constants'
import {
  FFMPEG_BINARY,
  ffmpegBinFile,
} from '../src/service/livestream/stream-engine/ffmpeg/ffmpegBinFile'
import { hostTargetTriple } from '../src/service/livestream/stream-engine/ffmpeg/hostTargetTriple'
import {
  AUDIO_PROCESS_BINARY,
  audioProcessFile,
} from '../src/service/mixing/audio/audioProcessFile'
import {
  PLUGIN_HOST_BINARY,
  pluginHostFile,
} from '../src/service/mixing/audio/pluginHostFile'
import {
  OS_STORE_SERVICE,
  osEntryName,
} from '../src/service/secret-store/data-key/osKeyStore'

const PORT = Number(process.env.SMOKE_PORT) || 3098
/** The built bundle to check (`--app`), or null to compile a sidecar. */
function builtAppArg(): string | null {
  const index = process.argv.indexOf('--app')
  if (index < 0) return null
  const app = process.argv[index + 1]
  if (!app || app.startsWith('--'))
    throw new Error('Usage: --app <Church Hub.app>')
  return resolve(app)
}
const BUILT_APP = builtAppArg()
/** numberOfDFGCompiles' answer when JavaScriptCore runs without its JIT. */
const JIT_OFF = 1_000_000
/** Where `bun install` fetched this OS's FFmpeg (scripts/fetch-ffmpeg.ts). */
const FETCHED_FFMPEG = resolve(
  import.meta.dir,
  '../../../tauri/bin',
  ffmpegBinFile(hostTargetTriple()),
)
/** Where `bun install` built this OS's audio process (scripts/build-audio.ts). */
const BUILT_AUDIO = resolve(
  import.meta.dir,
  '../../../tauri/bin',
  audioProcessFile(hostTargetTriple()),
)
/** And the Host FX plug-in host next to it. */
const BUILT_PLUGIN_HOST = resolve(
  import.meta.dir,
  '../../../tauri/bin',
  pluginHostFile(hostTargetTriple()),
)
// 127.0.0.1, not "localhost": Bun on Linux resolves localhost to ::1 first
// while the server binds IPv4 only, so a fetch would hang.
const BASE_URL = `http://127.0.0.1:${PORT}`
/** tauri.conf.json's productName: it names the .app and the install folders. */
const PRODUCT_NAME: string = JSON.parse(
  readFileSync(
    resolve(import.meta.dir, '../../../tauri/tauri.conf.json'),
    'utf8',
  ),
).productName
/** Mixing's Python package for agents, a `python` resource in tauri.conf.json. */
const PYTHON_PACKAGE_DIR = resolve(import.meta.dir, '../python')
const BUNDLED_BACKGROUNDS_DIR = resolve(
  import.meta.dir,
  '../../../tauri/resources',
  DEFAULT_BACKGROUND_MEDIA_RESOURCE_DIR,
)
/** The sample hymns, shipped in the client build (client-dist/sample-hymns). */
const SAMPLE_HYMNS_DIR = resolve(
  import.meta.dir,
  '../../client/public/sample-hymns',
)
/** Where the bundle keeps the client build, as tauri.conf.json bundles it. */
const CLIENT_DIST_RESOURCE = 'client-dist'

/**
 * The backend baked into the smoke build, and the one this machine sets at
 * run time: the run-time one wins (docs/backend-endpoint.md).
 */
const BAKED_BACKEND_URL = 'https://backend-baked.smoke.invalid'
const RUNTIME_BACKEND_URL = 'https://backend-runtime.smoke.invalid'

const output = { stdout: '', stderr: '' }

/** A failed check, already printed: main stops the sidecar, then the run exits 1. */
class SmokeFailure extends Error {}

function fail(message: string): never {
  process.stderr.write(
    `✗ ${message}\n--- stdout ---\n${output.stdout.slice(-4000)}\n--- stderr ---\n${output.stderr.slice(-4000)}\n`,
  )
  throw new SmokeFailure(message)
}

async function check(name: string, run: () => unknown | Promise<unknown>) {
  let outcome: unknown
  try {
    outcome = await run()
  } catch (error) {
    fail(`${name}: ${error instanceof Error ? error.message : error}`)
  }
  if (outcome === false) fail(name)
  process.stdout.write(`✓ ${name}\n`)
}

/** Where the bundle puts the sidecar binary and its resources on this OS. */
function bundleLayout(root: string) {
  if (process.platform === 'darwin') {
    const contents = join(root, `${PRODUCT_NAME}.app`, 'Contents')
    return {
      binDir: join(contents, 'MacOS'),
      resourcesDir: join(contents, 'Resources'),
    }
  }
  if (process.platform === 'linux') {
    return {
      binDir: join(root, 'usr', 'bin'),
      resourcesDir: join(root, 'usr', 'lib', PRODUCT_NAME),
    }
  }
  const installDir = join(root, PRODUCT_NAME)
  return { binDir: installDir, resourcesDir: installDir }
}

async function compile(binaryPath: string) {
  const build = spawn({
    cmd: [
      'bun',
      'build',
      '--compile',
      // The release flags (scripts/compile.ts): the boot server's worker is
      // built from function source, which minification rewrites.
      '--production',
      '--minify',
      '--minify-syntax',
      '--target',
      'bun',
      '--env=CHURCH_HUB_BUILD_*',
      ...windowsMetadata(),
      '--bundle',
      resolve(import.meta.dir, '../src/index.ts'),
      '--outfile',
      binaryPath,
    ],
    env: { ...process.env, CHURCH_HUB_BUILD_BACKEND_URL: BAKED_BACKEND_URL },
    stdout: 'pipe',
    stderr: 'pipe',
  })
  if ((await build.exited) !== 0)
    throw new Error(await new Response(build.stderr).text())
  if (!existsSync(binaryPath)) throw new Error(`no binary at ${binaryPath}`)
  // As compile.ts leaves it, so the check runs the sidecar the AppImage ships.
  if (process.platform === 'linux') await setLinuxRunpath(binaryPath)
  // Signed with its own entitlements, as compile.ts signs the bundled one.
  if (process.platform === 'darwin') signMacBinary(binaryPath, 'sidecar')
}

/**
 * The names Windows shows for the sidecar, from its version info: its
 * firewall's question reads "<FileDescription>, published by <CompanyName>".
 */
function windowsNames(binaryPath: string): Record<string, string> {
  const names = runWindowsPowerShell(
    '(Get-Item -LiteralPath $env:SMOKE_BINARY).VersionInfo | Select-Object ProductName, FileDescription, CompanyName | ConvertTo-Json',
    { SMOKE_BINARY: binaryPath },
  )
  process.stdout.write(`  version info: ${names}\n`)
  return JSON.parse(names)
}

/**
 * Drains a pipe into `output`: an unread pipe fills (~4 KiB on Windows) and
 * blocks the child on its next log line.
 */
function drain(stream: ReadableStream<Uint8Array>, sink: 'stdout' | 'stderr') {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  void (async () => {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      output[sink] += decoder.decode(value)
    }
  })()
}

async function waitForServer(proc: Subprocess | null, url: string) {
  for (let attempt = 0; attempt < 240; attempt++) {
    // A fetch that connects but never answers is cancelled and retried.
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) })
      if (res.ok) return
    } catch {
      // not ready yet
    }
    if (proc && proc.exitCode != null)
      throw new Error(`sidecar exited early with code ${proc.exitCode}`)
    await Bun.sleep(500)
  }
  throw new Error('sidecar did not answer within 2 minutes')
}

/**
 * Runs scripts/jitProbe.ts in the bundled sidecar acting as Bun
 * (BUN_BE_BUN=1), so under its own signature and entitlements: the JIT must
 * be on (a hardened binary without allow-jit falls back to the interpreter),
 * WebAssembly must compute, a Worker must answer.
 */
async function jitProbe(binaryPath: string): Promise<boolean> {
  const probe = spawn({
    cmd: [binaryPath, resolve(import.meta.dir, 'jitProbe.ts')],
    env: { PATH: process.env.PATH ?? '', BUN_BE_BUN: '1' },
    stdout: 'pipe',
    stderr: 'pipe',
    timeout: 60_000,
  })
  const stdout = await new Response(probe.stdout).text()
  if ((await probe.exited) !== 0)
    throw new Error(await new Response(probe.stderr).text())
  const result = JSON.parse(stdout) as {
    dfgCompiles: number
    wasmOk: boolean
    workerOk: boolean
  }
  process.stdout.write(`  probe: ${stdout.trim()}\n`)
  return (
    result.dfgCompiles > 0 &&
    result.dfgCompiles < JIT_OFF &&
    result.wasmOk &&
    result.workerOk
  )
}

/**
 * How the sidecar's MIDI start-up ended, from its log (the warm-up may
 * outlast the status request): the module loaded from `modulePath`, CoreMIDI
 * refused a client (macOS), or neither within 30 s.
 */
async function midiLoadOutcome(
  modulePath: string,
): Promise<'loaded' | 'refused' | 'failed'> {
  for (let i = 0; i < 60; i++) {
    if (output.stdout.includes(`Loaded MIDI native module from ${modulePath}`))
      return 'loaded'
    if (
      `${output.stdout}${output.stderr}`.includes(
        'CoreMIDI refused a MIDI client',
      )
    )
      return 'refused'
    if (`${output.stdout}${output.stderr}`.includes('MIDI is off'))
      return 'failed'
    await Bun.sleep(500)
  }
  return 'failed'
}

/** The `.node` native modules a process has loaded, by their files. */
function loadedNativeModules(pid: number): string[] {
  const files =
    process.platform === 'linux'
      ? readFileSync(`/proc/${pid}/maps`, 'utf8')
          .split('\n')
          .map((line) => line.split(/\s+/).slice(5).join(' '))
      : process.platform === 'win32'
        ? execFileSync(
            'powershell',
            [
              '-NoProfile',
              '-Command',
              `(Get-Process -Id ${pid}).Modules | ForEach-Object { $_.FileName }`,
            ],
            { encoding: 'utf8', stdio: 'pipe', timeout: 30_000 },
          ).split(/\r?\n/)
        : execFileSync('lsof', ['-p', String(pid), '-Fn'], {
            encoding: 'utf8',
            stdio: 'pipe',
            timeout: 30_000,
          })
            .split('\n')
            .filter((line) => line.startsWith('n'))
            .map((line) => line.slice(1))
  return files
    .map((file) => file.trim())
    .filter((file) => file.endsWith('.node'))
}

/** A path as the OS compares it: real (macOS temp is under /private), any case on Windows. */
function comparablePath(file: string): string {
  const real = existsSync(file) ? realpathSync(file) : file
  return process.platform === 'win32' ? real.toLowerCase() : real
}

/** A cookie signed in as the fresh install's super admin. */
async function adminCookie(baseUrl = BASE_URL): Promise<string> {
  const users = (await (
    await fetch(`${baseUrl}/api/auth/local-users`)
  ).json()) as { data: { id: number; isSuperAdmin: boolean }[] }
  const admin = users.data.find((user) => user.isSuperAdmin)
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: admin?.id }),
  })
  return (login.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
}

/** Removes the run's key from the OS secret store (never used on macOS). */
async function removeOsKey(keyId: string): Promise<void> {
  await Bun.secrets.delete({
    service: OS_STORE_SERVICE,
    name: osEntryName(keyId),
  })
}

/** The bundle's resources and FFmpeg around the sidecar about to be compiled. */
function layOutForCompile(workDir: string) {
  const { binDir, resourcesDir } = bundleLayout(workDir)
  mkdirSync(binDir, { recursive: true })
  cpSync(
    BUNDLED_BACKGROUNDS_DIR,
    join(resourcesDir, DEFAULT_BACKGROUND_MEDIA_RESOURCE_DIR),
    { recursive: true },
  )
  cpSync(PYTHON_PACKAGE_DIR, join(resourcesDir, 'python'), { recursive: true })
  cpSync(
    SAMPLE_HYMNS_DIR,
    join(resourcesDir, CLIENT_DIST_RESOURCE, 'sample-hymns'),
    { recursive: true },
  )
  // The MIDI module, as compile.ts copies it into the bundle's resources.
  const midiModule = join(resourcesDir, MIDI_NATIVE_RESOURCE)
  mkdirSync(dirname(midiModule), { recursive: true })
  copyFileSync(
    midiPrebuildFile(`midi-${process.platform}-${process.arch}`),
    midiModule,
  )
  // FFmpeg next to the sidecar, as Tauri's externalBin installs it.
  const exe = process.platform === 'win32' ? '.exe' : ''
  copyFileSync(FETCHED_FFMPEG, join(binDir, `${FFMPEG_BINARY}${exe}`))
  if (!existsSync(BUILT_AUDIO))
    fail(`no audio process at ${BUILT_AUDIO}: run \`bun run build:audio\``)
  copyFileSync(BUILT_AUDIO, join(binDir, `${AUDIO_PROCESS_BINARY}${exe}`))
  if (!existsSync(BUILT_PLUGIN_HOST))
    fail(`no plug-in host at ${BUILT_PLUGIN_HOST}: run \`bun run build:audio\``)
  copyFileSync(BUILT_PLUGIN_HOST, join(binDir, `${PLUGIN_HOST_BINARY}${exe}`))
  return { binaryPath: join(binDir, `sidecar${exe}`), resourcesDir }
}

/** A copy of the built bundle; ditto keeps its signatures. */
function copyBuiltApp(app: string, workDir: string) {
  execFileSync('ditto', [app, join(workDir, `${PRODUCT_NAME}.app`)], {
    stdio: 'pipe',
    timeout: 120_000,
  })
  const { binDir, resourcesDir } = bundleLayout(workDir)
  return { binaryPath: join(binDir, 'church-hub-sidecar'), resourcesDir }
}

async function main() {
  const workDir = mkdtempSync(join(tmpdir(), 'church-hub-smoke-'))
  const { binaryPath, resourcesDir } = BUILT_APP
    ? copyBuiltApp(BUILT_APP, workDir)
    : layOutForCompile(workDir)
  let proc: Subprocess<'ignore', 'pipe', 'pipe'> | undefined
  /** The run's throwaway key in the OS secret store, removed at the end. */
  let osKeyId: string | null = null

  try {
    if (!BUILT_APP) {
      await check('bun build --compile makes the sidecar', () =>
        compile(binaryPath),
      )
      await check('the build bakes in CHURCH_HUB_BUILD_BACKEND_URL', () =>
        readFileSync(binaryPath).includes(Buffer.from(BAKED_BACKEND_URL)),
      )
      if (process.platform === 'win32') {
        await check(
          `Windows names the sidecar ${PRODUCT_NAME}, not Bun by Oven (its firewall's question)`,
          () => {
            const names = windowsNames(binaryPath)
            return ['ProductName', 'FileDescription', 'CompanyName'].every(
              (key) => names[key] === PRODUCT_NAME,
            )
          },
        )
      }
    }

    proc = spawn({
      cmd: [binaryPath],
      env: {
        ...process.env,
        // Loopback only: no Windows firewall prompt per smoke run (T-193).
        CHURCH_HUB_LISTEN_HOST: '127.0.0.1',
        PORT: String(PORT),
        TAURI_MODE: 'true',
        // As the desktop shell passes it (Tauri's resource_dir: on Windows
        // with the extended-length prefix)
        CHURCH_HUB_RESOURCES_DIR:
          process.platform === 'win32'
            ? `\\\\?\\${resourcesDir}`
            : resourcesDir,
        CLIENT_DIST_PATH: join(resourcesDir, CLIENT_DIST_RESOURCE),
        CHURCH_HUB_DATA_DIR: join(workDir, 'data'),
        DATABASE_PATH: join(workDir, 'data', 'app.db'),
        CHURCH_HUB_BACKEND_URL: RUNTIME_BACKEND_URL,
        // The app's own check of every song source, 30 s after the start, would
        // hold the line the check below starts its run in.
        CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
      },
      stdout: 'pipe',
      stderr: 'pipe',
    })
    drain(proc.stdout, 'stdout')
    drain(proc.stderr, 'stderr')
    const sidecar = proc

    await check('the sidecar starts and answers /api/database/info', () =>
      waitForServer(sidecar, `${BASE_URL}/api/database/info`),
    )
    await check(
      'no "CFB is not defined" (a dependency dropped from the bundle)',
      () => !output.stderr.includes('CFB is not defined'),
    )
    await check(
      'the boot server ran in its worker, not on the main thread',
      () =>
        output.stdout.includes('Boot server listening') &&
        !output.stderr.includes('boot server runs on the main thread'),
    )
    await check(
      'the first start seeded the songs from the embedded fixture',
      async () => {
        const health = (await (await fetch(`${BASE_URL}/health`)).json()) as {
          ready: boolean
          firstRun: boolean
        }
        return (
          health.ready &&
          health.firstRun &&
          /Seeded \d+ song\(s\) from fixtures/.test(output.stdout)
        )
      },
    )
    await check(
      'MIDI start-up finished and MIDI requests answer',
      async () =>
        (await fetch(`${BASE_URL}/api/midi/status`)).status === 200 &&
        !output.stderr.includes('panic'),
    )
    await check(
      'Mixing (the vendored console core) loads and answers',
      async () => {
        const res = await fetch(`${BASE_URL}/api/mixing/status`, {
          headers: { cookie: await adminCookie() },
        })
        const { data } = (await res.json()) as { data: { state: string } }
        return res.status === 200 && data.state === 'disconnected'
      },
    )
    const midiOutcome = await midiLoadOutcome(
      join(resourcesDir, MIDI_NATIVE_RESOURCE),
    )
    if (midiOutcome === 'refused' && !BUILT_APP) {
      // A Mac without a CoreMIDI session (a headless CI runner) refuses every
      // MIDI client: nothing to load there. A built bundle is checked anyway.
      process.stdout.write(
        '  CoreMIDI refused a client here: MIDI checks skipped\n',
      )
    } else {
      await check(
        "the bundle's MIDI module loads from its resources (on macOS, library validation lets it in)",
        () => midiOutcome === 'loaded',
      )
      await check(
        'no native module is loaded from outside the bundle (none from the folder it was built in)',
        () => {
          const loaded = loadedNativeModules(sidecar.pid)
          process.stdout.write(`  native modules: ${loaded.join(', ')}\n`)
          const bundle = comparablePath(realpathSync(workDir))
          return (
            loaded.length > 0 &&
            loaded.every((file) => comparablePath(file).startsWith(bundle))
          )
        },
      )
    }
    if (BUILT_APP) {
      await check(
        "the bundle's signature lets JavaScriptCore JIT JavaScript and WebAssembly, and start a Worker",
        () => jitProbe(binaryPath),
      )
    }
    await check(
      'the bundled default backgrounds are in the gallery',
      async () => {
        // Cookie-less localhost requests get the view permissions.
        const res = await fetch(`${BASE_URL}/api/media/backgrounds`)
        const { data } = (await res.json()) as {
          data: { id: string; kind: string; size: number }[]
        }
        return DEFAULT_BACKGROUND_MEDIA.every(({ fileName, id }) => {
          const item = data.find((media) => media.id === id)
          return (
            item?.kind === 'video' &&
            item.size === statSync(join(BUNDLED_BACKGROUNDS_DIR, fileName)).size
          )
        })
      },
    )
    await check(
      'the music library starts with the bundled sample hymns, read from the bundle',
      async () => {
        const hymns = readdirSync(SAMPLE_HYMNS_DIR).filter((name) =>
          name.endsWith('.mp3'),
        )
        const cookie = await adminCookie()
        const bundle = comparablePath(realpathSync(workDir))
        // The folder is scanned in the background after the start.
        for (let attempt = 0; attempt < 40; attempt++) {
          const res = await fetch(`${BASE_URL}/api/music/files`, {
            headers: { cookie },
          })
          const { data } = (await res.json()) as { data: { path: string }[] }
          if (data.length === hymns.length) {
            return data.every(
              (file) =>
                existsSync(file.path) &&
                comparablePath(file.path).startsWith(bundle),
            )
          }
          await Bun.sleep(500)
        }
        return false
      },
    )
    if (process.platform === 'darwin') {
      // The helper must exit on its own, never boot a second server: a server
      // started by the probe used to kill the app on its port (v0.1.60).
      await check(
        'the CoreMIDI warm-up helper exits without starting a server',
        async () => {
          const helper = spawn({
            cmd: [binaryPath, '--warm-up-coremidi'],
            env: { PATH: process.env.PATH ?? '' },
            stdout: 'pipe',
            stderr: 'pipe',
            timeout: 20_000,
          })
          // 0: CoreMIDI gave a client; 2: it refused (the server retries).
          return (
            [0, 2].includes(await helper.exited) &&
            !(await new Response(helper.stdout).text()).includes('Server Ready')
          )
        },
      )
    }
    await check(
      "a MIDI file gets its verses' times and its sound in a helper process, with the embedded SoundFont",
      async () =>
        smokeMidiSound(BASE_URL, await adminCookie(), join(workDir, 'data')),
    )
    await check(
      'a backup is made in a helper process and restored over the open database',
      async () =>
        smokeBackup(BASE_URL, await adminCookie(), join(workDir, 'data')),
    )
    await check('the song updates run in a helper process', async () => {
      const cookie = await adminCookie()
      // No sources: the helper starts, checks nothing, and reports back.
      const run = await fetch(`${BASE_URL}/api/song-sources/updates/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ sourceIds: [] }),
      })
      if (run.status !== 202) return false
      for (let i = 0; i < 50; i++) {
        if (output.stdout.includes('Checked 0 sources')) {
          return !`${output.stdout}${output.stderr}`.includes(
            'song-updates ended',
          )
        }
        await Bun.sleep(200)
      }
      return false
    })
    await check(
      'CHURCH_HUB_BACKEND_URL overrides the baked-in backend',
      async () => {
        const res = await fetch(`${BASE_URL}/api/livestream/youtube/sign-in`, {
          method: 'POST',
          headers: { cookie: await adminCookie() },
        })
        const { data } = (await res.json()) as { data: { authUrl: string } }
        return data.authUrl.startsWith(`${RUNTIME_BACKEND_URL}/auth/youtube?`)
      },
    )
    await check(
      'saved secrets are sealed with a data key out of the database (Bun.secrets in the compiled sidecar; a file on macOS, never the Keychain)',
      async () => {
        const keyFile = JSON.parse(
          readFileSync(join(workDir, 'data', 'secret-key.json'), 'utf8'),
        ) as { id: string; store: 'os' | 'file' }
        if (keyFile.store === 'os') osKeyId = keyFile.id
        const status = (await (
          await fetch(`${BASE_URL}/api/secret-store`)
        ).json()) as { data?: { keptIn: string; locked: boolean } }
        process.stdout.write(`  data key kept in: ${status.data?.keptIn}\n`)
        const db = new Database(join(workDir, 'data', 'app.db'), {
          readonly: true,
        })
        const tokens = db
          .query<{ token: string }, []>('SELECT token FROM users')
          .all()
        db.close()
        return (
          status.data?.locked === false &&
          (status.data.keptIn === 'file') === (keyFile.store === 'file') &&
          (process.platform !== 'darwin' || keyFile.store === 'file') &&
          tokens.length > 0 &&
          tokens.every(({ token }) => token.startsWith('enc:v1:'))
        )
      },
    )
    await check(
      'the bundled FFmpeg runs next to the sidecar (the stream encoder probe)',
      async () => {
        const res = await fetch(`${BASE_URL}/api/livestream/source/encoder`, {
          headers: { cookie: await adminCookie() },
        })
        const { data } = (await res.json()) as { data?: { encoder: string } }
        process.stdout.write(`  video encoder: ${data?.encoder}\n`)
        return res.status === 200 && !!data?.encoder
      },
    )
    await check('the bundled FFmpeg speaks SRT and RTMPS', () => {
      // The one next to the sidecar: a built Intel bundle's, not this Mac's.
      const exe = process.platform === 'win32' ? '.exe' : ''
      const protocols = Bun.spawnSync([
        join(dirname(binaryPath), `${FFMPEG_BINARY}${exe}`),
        '-hide_banner',
        '-protocols',
      ])
        .stdout.toString()
        .split(/\s+/)
      return ['srt', 'rtmps'].every((p) => protocols.includes(p))
    })
    await check(
      'a shell runs in a terminal and its output comes back over /ws/terminal (Bun.Terminal, no native module)',
      async () =>
        (await smokeTerminal(BASE_URL, await adminCookie())).includes(
          'smoke-42',
        ),
    )
    await check(
      'the bundled audio process runs next to the sidecar and lists the sound cards',
      async () => {
        const res = await fetch(
          `${BASE_URL}/api/mixing/tools/osc_list_audio_devices`,
          {
            method: 'POST',
            headers: {
              cookie: await adminCookie(),
              'content-type': 'application/json',
            },
            body: '{}',
          },
        )
        const body = (await res.json()) as {
          data?: { devices: { id: string }[] }
        }
        const ids = body.data?.devices.map((device) => device.id) ?? []
        process.stdout.write(`  sound cards: ${ids.join(', ')}\n`)
        return res.status === 200 && ids.at(-1) === 'null'
      },
    )
    await check(
      'the bundled audio process finds the Host FX plug-in host next to itself',
      () => {
        const exe = process.platform === 'win32' ? '.exe' : ''
        const audio = join(dirname(binaryPath), `${AUDIO_PROCESS_BINARY}${exe}`)
        const { stdout } = Bun.spawnSync([audio], {
          stdin: Buffer.from('{"id":1,"action":"fx.plugins"}\n'),
          timeout: 30_000,
        })
        const reply = stdout
          .toString()
          .split('\n')
          .filter((line) => line.startsWith('{"id":1,'))
          .map(
            (line) => JSON.parse(line) as { result?: { available?: boolean } },
          )[0]
        return reply?.result?.available === true
      },
    )
    await check(
      'an agent mixes over `--mcp`: the bridge answers initialize, lists the know-how and the built-in playbooks, finds the bundled Python package, and ends with stdin',
      async () => {
        const res = await fetch(`${BASE_URL}/api/mixing/agents/connection`, {
          headers: { cookie: await adminCookie() },
        })
        const { data } = (await res.json()) as {
          data: { stdio: { env: Record<string, string> } }
        }
        const { replies, exitCode } = await smokeMcpBridge(
          binaryPath,
          data.stdio.env,
          [
            { method: 'prompts/list' },
            {
              method: 'tools/call',
              params: { name: 'list_playbooks', arguments: {} },
            },
            {
              method: 'tools/call',
              params: { name: 'data_paths', arguments: {} },
            },
          ],
        )
        const [initialize, prompts, playbooks, paths] = replies
        const text = (reply: typeof paths) =>
          (reply?.result?.content as { text: string }[] | undefined)?.[0]
            ?.text ?? ''
        const pythonPackage = (
          JSON.parse(text(paths) || '{}') as { pythonPackage?: string }
        ).pythonPackage
        process.stdout.write(
          `  prompts: ${(prompts?.result?.prompts as unknown[] | undefined)?.length}, python package: ${pythonPackage}\n`,
        )
        return (
          exitCode === 0 &&
          !!initialize?.result?.serverInfo &&
          ((prompts?.result?.prompts as unknown[] | undefined)?.length ?? 0) >
            0 &&
          text(playbooks).includes('line-check') &&
          pythonPackage === join(resourcesDir, 'python') &&
          existsSync(join(pythonPackage, 'church_hub', '__init__.py')) &&
          existsSync(join(pythonPackage, 'libraries.json')) &&
          existsSync(join(pythonPackage, 'constraints.txt'))
        )
      },
    )
    await check(
      '`--mcp` with Church Hub not answering says so (JSON-RPC -32000) and binds no port',
      async () => {
        const { replies, exitCode } = await smokeMcpBridge(
          binaryPath,
          { CHURCH_HUB_URL: 'http://127.0.0.1:9/api/mixing/mcp' },
          [],
        )
        return exitCode === 0 && replies[0]?.error?.code === -32000
      },
    )
    await check(
      "an agent's page renders with the bundled Preact runtime",
      async () => {
        const cookie = await adminCookie()
        const call = (name: string, input: unknown) =>
          fetch(`${BASE_URL}/api/mixing/tools/${name}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', cookie },
            body: JSON.stringify(input),
          }).then((r) => r.json() as Promise<{ data: Record<string, unknown> }>)
        const page = await call('page_show', {
          title: 'Smoke',
          jsx: 'export default function App() { return <p>smoke-page</p> }',
        })
        const html = await call('app_page_html', { id: page.data.id })
        await call('app_page_delete', { id: page.data.id })
        return (
          typeof html.data.html === 'string' &&
          html.data.html.includes('Content-Security-Policy') &&
          html.data.html.includes('smoke-page') &&
          html.data.html.length > 10_000
        )
      },
    )
    await check(
      'an agent-made component compiles: Tailwind with the design tokens, every loop guarded',
      async () => {
        const res = await fetch(`${BASE_URL}/api/mixing/tools/show_ui`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: await adminCookie(),
          },
          body: JSON.stringify({
            ui: {
              type: 'custom',
              title: 'Smoke',
              tsx: 'export default function App() { let n = 0; while (n < 3) n++; return <p className="bg-panel bg-gray-800 p-2">{n}</p> }',
            },
          }),
        })
        const text = await res.text()
        const body = JSON.parse(text) as { data?: { warnings?: string[] } }
        // The warning ends with the classes that made no style: the palette
        // one, never the token one (the compile also guarded the loop).
        const unknown = body.data?.warnings?.[0]?.split('): ')[1]
        if (res.status !== 200 || unknown !== 'bg-gray-800') {
          throw new Error(`HTTP ${res.status}: ${text.slice(0, 600)}`)
        }
      },
    )
    await check(
      'no ReferenceError on the way',
      () => !output.stderr.includes('ReferenceError'),
    )
    if (canSmokeWindowsFirewall()) {
      proc.kill()
      await proc.exited
      await check(
        "run by an ordinary Windows user, the sidecar sees that Windows' firewall blocks it, and says so when it can't tell",
        () =>
          smokeWindowsFirewall({
            binaryPath,
            clientDist: join(resourcesDir, CLIENT_DIST_RESOURCE),
            port: PORT + 1,
            waitForServer: (url) => waitForServer(null, url),
            adminCookie,
          }),
      )
    } else if (process.platform === 'win32') {
      process.stdout.write(
        '  Firewall check skipped: it makes a Windows user, on GitHub-hosted machines only\n',
      )
    }
  } finally {
    proc?.kill()
    // Windows keeps the .exe locked until the process has exited
    await proc?.exited
    rmSync(workDir, { recursive: true, force: true, maxRetries: 3 })
    if (osKeyId) await removeOsKey(osKeyId)
  }
}

try {
  await main()
} catch (error) {
  if (!(error instanceof SmokeFailure)) throw error
  process.exit(1)
}
