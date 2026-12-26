/**
 * A release's full tests: every check and test the project has, in one
 * command. First what opens no browser, all at once (lint, the types of each
 * app and of the backend, the Rust crates' tests), each one's output printed
 * whole as it ends; then app's own test:full (the kept unit tests and the
 * whole e2e suite), run even when a check failed, so one run tells everything.
 *
 * It installs the dependencies first (nothing to do when they are there):
 * Superfactory runs a release's tests in a fresh copy that has none.
 *
 * Usage: bun app/scripts/full-tests.ts (the root package.json's test:full)
 */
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

const CHECKS = [
  { cwd: 'app', command: ['bun', 'run', 'lint'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'apps/client'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'apps/server'] },
  { cwd: 'app', command: ['bunx', 'tsc', '--noEmit', '-p', 'apps/landing'] },
  { cwd: 'churchhub-backend', command: ['bun', 'run', 'typecheck'] },
  {
    cwd: 'app/tauri/crates',
    command: ['cargo', 'test', '--workspace', '--no-fail-fast'],
  },
]

const results = await Promise.all(
  CHECKS.map(async ({ cwd, command }) => {
    const child = Bun.spawn(command, {
      cwd: `${REPO_ROOT}${cwd}`,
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

const suite = Bun.spawn(['bun', 'run', 'test:full'], {
  cwd: `${REPO_ROOT}app`,
  stdio: ['inherit', 'inherit', 'inherit'],
})
const suitePassed = (await suite.exited) === 0
process.exit(suitePassed && results.every(Boolean) ? 0 : 1)
