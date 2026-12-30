import {
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  symlinkSync,
  utimesSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { reapStaleRunDirs } from './helpers/reap-stale-run-dirs'
import { e2eRunDir, RUN_DIR_PREFIX } from './helpers/run-dir'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'

/**
 * The suite's temp folders all go in its run's own folder, which
 * globalTeardown removes, and a killed run's folder is reaped by the next
 * run (T-328: 1,223 folders of 254 MB were left in a RAM-backed /tmp).
 */
test('the suite keeps its temp folders in one run folder and reaps killed runs', async () => {
  const runDir = e2eRunDir()

  await test.step('a temp folder lands in the run folder, under the OS temp dir', () => {
    expect(dirname(runDir)).toBe(tmpdir())
    expect(runDir.startsWith(join(tmpdir(), RUN_DIR_PREFIX))).toBe(true)
    const dir = makeTempDir('church-hub-e2e-probe-')
    try {
      expect(dirname(dir)).toBe(runDir)
    } finally {
      removeTempDir(dir)
    }
  })

  await test.step('an extra server makes its data folder only when used, and removes it on dispose', async () => {
    const before = readdirSync(runDir)
    const server = new ExtraServer()
    expect(readdirSync(runDir)).toEqual(before)
    const { dataDir } = server
    expect(dirname(dataDir)).toBe(runDir)
    expect(existsSync(dataDir)).toBe(true)
    await server.dispose()
    expect(existsSync(dataDir)).toBe(false)
    expect(readdirSync(runDir)).toEqual(before)
  })

  await test.step('only an old run folder whose runner is gone is reaped', () => {
    const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000)
    const runFolder = (pid: number, ageOf?: Date) => {
      const dir = join(tmpdir(), `${RUN_DIR_PREFIX}${pid}-t328${pid}`)
      mkdirSync(join(dir, 'church-hub-e2e-abc123'), { recursive: true })
      if (ageOf) utimesSync(dir, ageOf, ageOf)
      return dir
    }
    // No pid reaches 2^22 on Linux, nor these on macOS and Windows.
    const killed = runFolder(4_000_001, fourHoursAgo)
    const killedRecently = runFolder(4_000_002)
    const stillRunning = runFolder(process.pid, fourHoursAgo)
    try {
      reapStaleRunDirs()
      expect(existsSync(killed)).toBe(false)
      expect(existsSync(killedRecently)).toBe(true)
      expect(existsSync(stillRunning)).toBe(true)
      expect(existsSync(runDir)).toBe(true)
    } finally {
      for (const dir of [killed, killedRecently, stillRunning])
        removeTempDir(dir)
    }
  })

  await test.step('a folder another run removed at the same moment stops nothing, and the rest is still reaped', () => {
    // Listed, but gone once looked at, as when two parts of a run start together.
    const gone = join(tmpdir(), `${RUN_DIR_PREFIX}4000003-t446`)
    symlinkSync(join(tmpdir(), 'church-hub-no-such-folder'), gone, 'junction')
    const killed = join(tmpdir(), `${RUN_DIR_PREFIX}4000004-t446`)
    mkdirSync(killed)
    const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000)
    utimesSync(killed, fourHoursAgo, fourHoursAgo)
    try {
      reapStaleRunDirs()
      expect(existsSync(killed)).toBe(false)
    } finally {
      rmSync(gone, { force: true })
      removeTempDir(killed)
    }
  })
})
