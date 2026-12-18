import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

const E2E_DIR = dirname(fileURLToPath(import.meta.url))
const PROBE = join(
  E2E_DIR,
  '..',
  '..',
  'server',
  'scripts',
  'audio-lifecycle-probe.ts',
)

/**
 * The audio process's life (docs/audio-process.md): it starts on the first
 * request, stops on its own once idle, a crash fails the request waiting on
 * it, and the next request starts a new one. The probe drives the server's
 * own client with a short idle time and reports what it saw.
 */
test.describe('Mixing: the audio process starts on use and stops when idle', () => {
  test('starts on first use, stops when idle, restarts after a crash', () => {
    const run = spawnSync('bun', [PROBE], {
      env: { ...process.env, CHURCH_HUB_AUDIO_IDLE_MS: '300' },
      encoding: 'utf8',
      timeout: 60_000,
    })
    expect(run.status, run.stderr).toBe(0)
    const seen = JSON.parse(run.stdout.trim().split('\n').at(-1) ?? '{}')

    expect(seen.pidBefore, 'nothing runs before the first request').toBeNull()
    expect(seen.first.pidMatches).toBe(true)

    expect(seen.stoppedWhenIdle, 'it exits once idle').toBe(true)
    expect(seen.idleExit).toEqual({ code: 0, busy: false })
    expect(seen.pidAfterIdle).toBeNull()

    expect(seen.second.pid, 'the next request starts it again').not.toBe(
      seen.first.pid,
    )
    expect(seen.crash).toEqual({ rejected: true, code: 'unavailable' })
    expect(seen.crashExit.code).not.toBe(0)
    expect(seen.third.pid).not.toBe(seen.second.pid)
  })
})
