/**
 * A release's full tests: every check and test the project has, in one
 * command, all at once: what opens no browser (lint, the types of each app
 * and of the backend, the tests of the Rust crates and of the desktop shell),
 * each one's output printed whole as it ends, and app's own test:full (the
 * kept unit tests and the whole e2e suite). None waits for another or stops
 * at another's failure, so one run tells everything. The checks give way to
 * the suite, whose specs wait for a browser. The tests of live sound (the
 * audio sidecar's and Host FX's) go by the clock on the wall: they are built
 * meanwhile and run last, alone.
 *
 * It installs the dependencies first (nothing to do when they are there):
 * Superfactory runs a release's tests in a fresh copy that has none.
 *
 * Usage: bun app/scripts/full-tests.ts (the root package.json's test:full)
 */
import { constants, getPriority, setPriority } from 'node:os'
import { fileURLToPath } from 'node:url'

import { requireProjectBun } from './requireProjectBun'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))

requireProjectBun()

for (const cwd of ['app', 'churchhub-backend']) {
  const install = Bun.spawn(['bun', 'install', '--frozen-lockfile'], {
    cwd: `${REPO_ROOT}${cwd}`,
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  if ((await install.exited) !== 0) {
    throw new Error(`bun install failed in ${cwd}`)
  }
}

/** What an installer packs and a test copy hasn't: the desktop shell's tests need none of it. */
const NOTHING_PACKED = JSON.stringify({
  build: { frontendDist: null },
  bundle: { externalBin: null, resources: null },
})

interface Check {
  cwd: string
  command: string[]
  env?: object
}

const LIVE_SOUND = ['church-hub-audio', 'church-hub-hostfx']
const LIVE_SOUND_TESTS = [
  ...['cargo', 'test', '--no-fail-fast'],
  ...LIVE_SOUND.flatMap((crate) => ['-p', crate]),
]

const CHECKS: Check[] = [
  { cwd: 'app', command: ['bun', 'run', 'lint'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'apps/client'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'apps/server'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'apps/landing'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'scripts'] },
  { cwd: 'churchhub-backend', command: ['bun', 'run', 'typecheck'] },
  {
    cwd: 'app/tauri/crates',
    command: [
      ...['cargo', 'test', '--workspace', '--no-fail-fast'],
      ...LIVE_SOUND.flatMap((crate) => ['--exclude', crate]),
    ],
  },
  { cwd: 'app/tauri/crates', command: [...LIVE_SOUND_TESTS, '--no-run'] },
  {
    cwd: 'app/tauri',
    command: ['cargo', 'test', '--no-fail-fast'],
    env: { TAURI_CONFIG: NOTHING_PACKED },
  },
]

/** Runs one check, prints its output whole as it ends, and says whether it passed. */
async function run(
  { cwd, command, env }: Check,
  priority = constants.priority.PRIORITY_NORMAL,
): Promise<boolean> {
  const child = Bun.spawn(command, {
    cwd: `${REPO_ROOT}${cwd}`,
    env: { ...process.env, ...env },
    stdout: 'pipe',
    stderr: 'pipe',
  })
  if (priority > getPriority()) setPriority(child.pid, priority)
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  process.stdout.write(
    `\n[check] ${command.join(' ')} in ${cwd}: ${code === 0 ? 'passed' : `FAILED (exit ${code})`}\n${out}${err}`,
  )
  return code === 0
}

const suite = Bun.spawn(['bun', 'run', 'test:full'], {
  cwd: `${REPO_ROOT}app`,
  stdio: ['inherit', 'inherit', 'inherit'],
})
const passed = await Promise.all([
  suite.exited.then((code) => code === 0),
  ...CHECKS.map((check) => run(check, constants.priority.PRIORITY_LOW)),
])
passed.push(await run({ cwd: 'app/tauri/crates', command: LIVE_SOUND_TESTS }))

process.exit(passed.every(Boolean) ? 0 : 1)
