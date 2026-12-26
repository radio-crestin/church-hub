/**
 * A release's full tests: every check and test the project has, in one
 * command, all at once: what opens no browser (lint, the types of each app
 * and of the backend, the tests of the Rust crates and of the desktop shell),
 * each one's output printed whole as it ends, and app's own test:full (the
 * kept unit tests and the whole e2e suite). None waits for another or stops
 * at another's failure, so one run tells everything. The checks give way to
 * the suite, whose specs wait for a browser.
 *
 * It installs the dependencies first (nothing to do when they are there):
 * Superfactory runs a release's tests in a fresh copy that has none.
 *
 * Usage: bun app/scripts/full-tests.ts (the root package.json's test:full)
 */
import { constants, setPriority } from 'node:os'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))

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

const CHECKS: { cwd: string; command: string[]; env?: object }[] = [
  { cwd: 'app', command: ['bun', 'run', 'lint'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'apps/client'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'apps/server'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'apps/landing'] },
  { cwd: 'churchhub-backend', command: ['bun', 'run', 'typecheck'] },
  {
    cwd: 'app/tauri/crates',
    command: ['cargo', 'test', '--workspace', '--no-fail-fast'],
  },
  {
    cwd: 'app/tauri',
    command: ['cargo', 'test', '--no-fail-fast'],
    env: { TAURI_CONFIG: NOTHING_PACKED },
  },
]

const suite = Bun.spawn(['bun', 'run', 'test:full'], {
  cwd: `${REPO_ROOT}app`,
  stdio: ['inherit', 'inherit', 'inherit'],
})
// What starts from here on inherits it: the checks, not the suite.
setPriority(constants.priority.PRIORITY_BELOW_NORMAL)
const results = await Promise.all(
  CHECKS.map(async ({ cwd, command, env }) => {
    const child = Bun.spawn(command, {
      cwd: `${REPO_ROOT}${cwd}`,
      env: { ...process.env, ...env },
      stdout: 'pipe',
      stderr: 'pipe',
    })
    const [out, err, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ])
    process.stdout.write(
      `\n[check] ${command.join(' ')} in ${cwd}: ${code === 0 ? 'passed' : `FAILED (exit ${code})`}\n${out}${err}`,
    )
    return code === 0
  }),
)

const suitePassed = (await suite.exited) === 0
process.exit(suitePassed && results.every(Boolean) ? 0 : 1)
