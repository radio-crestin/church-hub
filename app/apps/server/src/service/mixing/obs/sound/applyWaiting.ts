import { applyObsSound } from './applyObsSound'
import { readObsSound } from './store/readObsSound'
import { isConsoleConnected } from '../../broadcast/follow/isConsoleConnected'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { systemWriter } from '../../recordings/recorder/systemWriter'

/** A stream cut off and started again, or an OBS restarted, is one service: nothing is switched in between. */
export const CALM_MS = 60_000

let lastLive = Date.now()

/** A service may be going on now, whatever OBS says yet. */
export function maybeLive(): void {
  lastLive = Date.now()
}

/** No service is live, nor was one a moment ago. */
export function offAir(now: number): boolean {
  if (serviceLiveNow()) {
    maybeLive()
    return false
  }
  return now - lastLive >= CALM_MS
}

/** The sound chosen while a service was live is switched to once it has ended. */
export async function applyWaiting(now = Date.now()): Promise<void> {
  if (!offAir(now)) return
  const { waiting, failed } = readObsSound()
  if (!waiting) return
  // The mixer is off, as after most services: the choice waits for it, once OBS had no sound straight from it either.
  if (!isConsoleConnected() && (waiting === 'church-hub' || failed)) return
  await applyObsSound(waiting, systemWriter('OBS sound'))
}
