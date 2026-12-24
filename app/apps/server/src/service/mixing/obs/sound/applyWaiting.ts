import { applyObsSound } from './applyObsSound'
import { readObsSound } from './store/readObsSound'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { systemWriter } from '../../recordings/recorder/systemWriter'

/** A stream cut off and started again, or an OBS restarted, is one service: nothing is switched in between. */
export const CALM_MS = 60_000

let lastLive = Date.now()

/** A service may be going on now, whatever OBS says yet. */
export function maybeLive(): void {
  lastLive = Date.now()
}

/** The sound chosen while a service was live is switched to once it has ended. */
export async function applyWaiting(now = Date.now()): Promise<void> {
  if (serviceLiveNow()) {
    maybeLive()
    return
  }
  const { waiting } = readObsSound()
  if (!waiting || now - lastLive < CALM_MS) return
  await applyObsSound(waiting, systemWriter('OBS sound'))
}
