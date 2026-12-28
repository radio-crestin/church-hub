import { startBroadcast } from './startBroadcast'
import { listAudioDevices } from '../../audio/listAudioDevices'
import { mixingLogger } from '../../logger'
import { hasOwnInput } from '../cards/hasOwnInput'
import { InputsMissingError } from '../cards/inputsMissingError'
import { mixCanRun } from '../cards/mixCanRun'
import { addBroadcastEvent } from '../events/broadcastEvents'
import { readBroadcast } from '../store/readBroadcast'

/** The wait before the first try; it doubles each try, up to MAX_WAIT_MS. */
const FIRST_WAIT_MS = 1_000
const MAX_WAIT_MS = 30_000
const MAX_TRIES = 8
/** A mix that ran this long since it came back starts counting its tries again. */
const STEADY_MS = 60_000

let tries = 0
let backAt = 0
let timer: ReturnType<typeof setTimeout> | undefined

async function retry(): Promise<void> {
  timer = undefined
  tries += 1
  const { config, live } = readBroadcast()
  if (!live.enabled || !mixCanRun(config)) return
  try {
    // An input that was unplugged may be back, under another id.
    if (hasOwnInput(config)) await listAudioDevices(true)
    await startBroadcast()
    backAt = Date.now()
    mixingLogger.info('Broadcast mix: running again', { try: tries })
  } catch (error) {
    mixingLogger.warn('Broadcast mix: starting it again failed', {
      try: tries,
      error: String(error),
    })
    // Nothing is wrong with the mix: it waits for its input to be plugged in again, however long.
    if (error instanceof InputsMissingError) {
      tries = Math.min(tries, MAX_TRIES - 1)
    }
    scheduleRetry()
  }
}

function scheduleRetry(): void {
  if (timer) return
  if (tries >= MAX_TRIES) {
    mixingLogger.error('Broadcast mix: it did not come back, given up', {
      tries,
    })
    addBroadcastEvent({
      at: Date.now(),
      kind: 'error',
      message: `It did not start again after ${tries} tries`,
    })
    return
  }
  const wait = Math.min(FIRST_WAIT_MS * 2 ** tries, MAX_WAIT_MS)
  timer = setTimeout(() => void retry(), wait)
  timer.unref?.()
}

/**
 * The mix stopped by itself (the audio process died, the card went, the mix
 * thread failed) while it was enabled: it starts again after 1 s, 2 s, 4 s…
 * (at most 30 s apart), until it does or 8 tries failed; one whose inputs are
 * all unplugged waits for them. One that keeps dying soon after it came back
 * uses the tries up.
 */
export function recoverBroadcast(): void {
  if (!readBroadcast().live.enabled) return
  if (Date.now() - backAt > STEADY_MS) tries = 0
  scheduleRetry()
}

/** Started or stopped on purpose: a comeback under way is over. */
export function endBroadcastRecovery(): void {
  clearTimeout(timer)
  timer = undefined
  tries = 0
}
