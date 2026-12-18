/** biome-ignore-all lint/suspicious/noConsole: it prints its findings */
/**
 * Drives the audio process through its life as the server's client does, and
 * prints what happened as JSON: e2e/mixing-audio-lifecycle.api.spec.ts checks
 * it. Run with CHURCH_HUB_AUDIO_IDLE_MS set short.
 *
 *   bun scripts/audio-lifecycle-probe.ts
 */
import { AudioProcessError } from '../src/service/mixing/audio/audioProcessError'
import {
  audioProcessPid,
  audioRequest,
  onAudioEvent,
} from '../src/service/mixing/audio/audioSidecarClient'
import type { AudioEvent } from '../src/service/mixing/audio/types'

const IDLE_MS = Number(process.env.CHURCH_HUB_AUDIO_IDLE_MS)
if (!IDLE_MS || IDLE_MS > 5_000)
  throw new Error('Set CHURCH_HUB_AUDIO_IDLE_MS to a short idle time')

const exits: AudioEvent[] = []
onAudioEvent((event) => {
  if (event.event === 'process.exited') exits.push(event)
})

const hello = () => audioRequest<{ pid: number }>('process.hello')

async function until(what: () => boolean, ms: number): Promise<boolean> {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (what()) return true
    await Bun.sleep(20)
  }
  return what()
}

const pidBefore = audioProcessPid()
const first = await hello()
const pidFirst = audioProcessPid()

// Idle: stdin closes after IDLE_MS and the process exits by itself.
const stoppedWhenIdle = await until(() => exits.length === 1, IDLE_MS + 5_000)
const idleExit = exits[0]
const pidAfterIdle = audioProcessPid()

const second = await hello()

// A crash while a request waits: the request fails, the next one starts a new process.
const waiting = audioRequest('devices.list', { refresh: true })
process.kill(second.pid, 'SIGKILL')
const crash = await waiting.then(
  () => ({ rejected: false, code: null as string | null }),
  (error) => ({
    rejected: true,
    code: error instanceof AudioProcessError ? error.code : String(error),
  }),
)
await until(() => exits.length === 2, 5_000)
const third = await hello()

console.log(
  JSON.stringify({
    pidBefore,
    first: { pid: first.pid, pidMatches: first.pid === pidFirst },
    stoppedWhenIdle,
    idleExit: idleExit && { code: idleExit.code, busy: idleExit.busy },
    pidAfterIdle,
    second: { pid: second.pid },
    crash,
    crashExit: exits[1] && { code: exits[1].code },
    third: { pid: third.pid },
  }),
)
process.exit(0)
