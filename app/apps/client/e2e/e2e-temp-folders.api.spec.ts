import { execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  symlinkSync,
  utimesSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import globalTeardown from './global-teardown'
import { ExtraServer } from './helpers/extra-server'
import { hasRoomInMemory, MEMORY_DISK } from './helpers/memory-disk'
import { reapStaleRunDirs } from './helpers/reap-stale-run-dirs'
import { e2eMemoryRunDir, e2eRunDir, RUN_DIR_PREFIX } from './helpers/run-dir'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import { BASE_PORT } from '../playwright.config'

/**
 * The suite's temp folders all go in its run's own folder, which
 * globalTeardown removes, and a killed run's folder is reaped by the next
 * run (T-328: 1,223 folders of 254 MB were left in a RAM-backed /tmp).
 */
test('the suite keeps its temp folders in one run folder and reaps killed runs', async () => {
  const runDir = e2eRunDir()
  // Where a temp folder may go: on the disk, or in memory while there is plenty.
  const runDirs = [runDir, e2eMemoryRunDir()]
  const made = () =>
    runDirs.map((dir) => (existsSync(dir) ? readdirSync(dir).sort() : []))

  await test.step('a temp folder lands in the run folder, under the OS temp dir or in memory', () => {
    expect(dirname(runDir)).toBe(tmpdir())
    expect(basename(runDir).startsWith(RUN_DIR_PREFIX)).toBe(true)
    const dir = makeTempDir('church-hub-e2e-probe-')
    try {
      expect(runDirs).toContain(dirname(dir))
    } finally {
      removeTempDir(dir)
    }
  })

  await test.step('an extra server makes its data folder only when used, and removes it on dispose', async () => {
    const before = made()
    const server = new ExtraServer()
    expect(made()).toEqual(before)
    const { dataDir } = server
    expect(runDirs).toContain(dirname(dataDir))
    expect(existsSync(dataDir)).toBe(true)
    await server.dispose()
    expect(existsSync(dataDir)).toBe(false)
    expect(made()).toEqual(before)
  })

  for (const base of [tmpdir(), MEMORY_DISK].filter(existsSync))
    await test.step(`of the runs whose runner is gone, an old one's folder and our own's are reaped from ${base}`, () => {
      const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000)
      const runFolder = (pid: number, ageOf?: Date, mark = 'another') => {
        const dir = join(base, `${RUN_DIR_PREFIX}${pid}-t328${pid}-${mark}`)
        mkdirSync(join(dir, 'church-hub-e2e-abc123'), { recursive: true })
        if (ageOf) utimesSync(dir, ageOf, ageOf)
        return dir
      }
      // No pid reaches 2^22 on Linux, nor these on macOS and Windows.
      const killed = runFolder(4_000_001, fourHoursAgo)
      const killedRecently = runFolder(4_000_002)
      const stillRunning = runFolder(process.pid, fourHoursAgo)
      // Our own, on these ports: a run killed a moment ago.
      const ownMark = runDir.split('-').at(-1)
      const ownKilled = runFolder(4_000_003, undefined, ownMark)
      const ownRunning = runFolder(process.pid, undefined, ownMark)
      const inUse = makeTempDir('church-hub-e2e-probe-')
      try {
        reapStaleRunDirs()
        expect(existsSync(killed)).toBe(false)
        expect(existsSync(ownKilled)).toBe(false)
        expect(existsSync(killedRecently)).toBe(true)
        expect(existsSync(ownRunning)).toBe(true)
        expect(existsSync(stillRunning)).toBe(true)
        expect(existsSync(inUse)).toBe(true)
      } finally {
        for (const dir of [
          killed,
          killedRecently,
          stillRunning,
          ownKilled,
          ownRunning,
          inUse,
        ])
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

test('a temp folder is kept in memory only while the machine has plenty', () => {
  const GB = 1024 ** 3
  const plenty = {
    freeMemory: 32 * GB,
    totalMemory: 64 * GB,
    memoryDisk: { size: 32 * GB, free: 30 * GB },
  }
  expect(hasRoomInMemory(plenty)).toBe(true)
  // Short of memory, whatever the memory disk could hold: a large machine
  // keeps a quarter of its memory for others, a small one 8 GB.
  expect(hasRoomInMemory({ ...plenty, freeMemory: 15 * GB })).toBe(false)
  const small = { ...plenty, totalMemory: 16 * GB }
  expect(hasRoomInMemory({ ...small, freeMemory: 9 * GB })).toBe(true)
  expect(hasRoomInMemory({ ...small, freeMemory: 7 * GB })).toBe(false)
  // Windows and macOS have no memory disk; Docker's is tiny.
  expect(hasRoomInMemory({ ...plenty, memoryDisk: undefined })).toBe(false)
  const tiny = { size: 0.06 * GB, free: 0.06 * GB }
  expect(hasRoomInMemory({ ...plenty, memoryDisk: tiny })).toBe(false)
  // More than half full: the rest is for the other programs that use it.
  const filling = { size: 32 * GB, free: 15 * GB }
  expect(hasRoomInMemory({ ...plenty, memoryDisk: filling })).toBe(false)
})

test('a temp folder is in memory when the machine has room, else on the disk', async () => {
  // Again when others' work took or freed the room between the two looks.
  await expect(() => {
    const hasRoom = hasRoomInMemory()
    const dir = makeTempDir('church-hub-e2e-probe-')
    removeTempDir(dir)
    expect(hasRoomInMemory()).toBe(hasRoom)
    expect(dirname(dir)).toBe(hasRoom ? e2eMemoryRunDir() : e2eRunDir())
  }).toPass({ timeout: 10_000 })
})

test("a run's end empties its folder on the disk and in memory, and no other's", () => {
  const ownRunDir = e2eRunDir()
  const inUse = makeTempDir('church-hub-e2e-probe-')
  const ended = `${RUN_DIR_PREFIX}4000449-t449ended-another`
  const folders = [tmpdir(), MEMORY_DISK]
    .filter(existsSync)
    .map((base) => join(base, ended))
  try {
    for (const dir of folders)
      mkdirSync(join(dir, 'church-hub-e2e-left'), { recursive: true })
    process.env.CHURCH_HUB_E2E_RUN_DIR = join(tmpdir(), ended)
    globalTeardown()
    expect(folders.filter(existsSync)).toEqual([])
    expect(existsSync(inUse)).toBe(true)
  } finally {
    process.env.CHURCH_HUB_E2E_RUN_DIR = ownRunDir
    for (const dir of [...folders, inUse]) removeTempDir(dir)
  }
})

test('a run from another copy of the checkout knows our folder as its own, on the same ports only', () => {
  const copy = makeTempDir('church-hub-e2e-copy-')
  try {
    cpSync(fileURLToPath(new URL('./helpers', import.meta.url)), copy, {
      recursive: true,
    })
    const isOursThere = (firstPort: number) => {
      const code = `
        import { isOwnRunDir, nameE2eRunDir } from ${JSON.stringify(join(copy, 'run-dir.ts'))}
        nameE2eRunDir(${firstPort})
        process.stdout.write(String(isOwnRunDir(${JSON.stringify(basename(e2eRunDir()))})))
      `
      return execFileSync('bun', ['-e', code], {
        env: { ...process.env, CHURCH_HUB_E2E_RUN_DIR: undefined },
        stdio: 'pipe',
        encoding: 'utf8',
      })
    }
    expect(isOursThere(BASE_PORT)).toBe('true')
    expect(isOursThere(BASE_PORT + 100)).toBe('false')
  } finally {
    removeTempDir(copy)
  }
})
