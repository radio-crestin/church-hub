import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'

import { e2eBuildStamp } from './e2eBuildStamp'
import { E2E_BUILDS, type E2eBuild, type E2eBuildName } from './e2eBuilds'
import { CLIENT_DIR } from './repoPaths'
import { Database } from 'bun:sqlite'

const BUILD_TIMEOUT_MS = 15 * 60_000

/**
 * Makes a build the specs serve unless it was already made from exactly these
 * sources (`.build-stamp` in it, written last), so a run of a few specs
 * doesn't spend a minute on a build nothing changed. One process builds at a
 * time; the others wait for it and use what it made.
 */
export function ensureBuild(name: E2eBuildName): void {
  const build: E2eBuild = E2E_BUILDS[name]
  const stampFile = `${build.outDir}/.build-stamp`
  mkdirSync(`${CLIENT_DIR}dist-e2e`, { recursive: true })
  // SQLite's lock: the OS lets go of it when its holder dies, on every OS.
  const lock = new Database(`${CLIENT_DIR}dist-e2e/${name}.lock.db`)
  try {
    lock.exec(`PRAGMA busy_timeout = ${BUILD_TIMEOUT_MS}`)
    lock.exec('BEGIN EXCLUSIVE')
    const stamp = e2eBuildStamp(build)
    if (
      existsSync(stampFile) &&
      readFileSync(stampFile, 'utf8').trim() === stamp
    ) {
      // As new as its sources, one of which may be saved again as it was:
      // require-built-client.ts goes by the time.
      utimesSync(stampFile, new Date(), new Date())
      process.stdout.write(`[test] the ${name} build is up to date\n`)
      return
    }
    process.stdout.write(`[test] making the ${name} build (sources changed)\n`)
    execFileSync('bun', build.args, {
      cwd: build.cwd,
      env: { ...process.env, ...build.env },
      stdio: 'inherit',
      timeout: BUILD_TIMEOUT_MS,
    })
    writeFileSync(stampFile, `${stamp}\n`)
  } finally {
    lock.close()
  }
}
