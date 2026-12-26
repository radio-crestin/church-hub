import { WEB_APP_API_ORIGIN } from '~/config'
import { startOverWithoutPc } from '~/features/app-runtime/service/startOver'
import { untilNothingUnsaved } from '~/features/app-runtime/service/unsavedText'
import { onPhoneSleep, untilShown } from '~/features/phone-sleep'
import type { ChurchBinding } from '~/features/public-app/service/churchBinding'
import { connectToPc } from '~/features/public-app/service/connectToPc'
import {
  installTunnel,
  setTunnelOpen,
  type Tunnel,
} from '~/features/remote-access'
import { createLogger } from '~/utils/logger'

const logger = createLogger('phone-join')

/** A computer that is on answers again within this; else it is off. */
const RECONNECT_MS = 8000
const LOOK_AGAIN_MS = 5000

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/**
 * The church computer off while the user has text not saved: looks for it
 * until it is on again, or nothing keeps the page any more (null).
 */
async function whileTextWaits(church: ChurchBinding): Promise<Tunnel | null> {
  const found = new AbortController()
  let free = false
  const leaving = untilNothingUnsaved({
    sayWaiting: true,
    signal: found.signal,
  }).then(() => {
    free = true
    return null
  })
  while (!free) {
    const next = await Promise.race([
      leaving,
      wait(LOOK_AGAIN_MS).then(() => connectToPc(church, RECONNECT_MS)),
    ])
    if (!next) continue
    found.abort()
    return next
  }
  return null
}

/**
 * The app on the church computer, through `tunnel`. When the tunnel closes
 * and the computer still answers (the network changed, it restarted), the
 * app goes on through a new one, its page as it is; the computer off, it
 * starts over on the phone's own copy, on the same page, once the user has
 * no text left to save. Long in the
 * background, the phone closes the tunnel and looks again once shown: no
 * WebRTC keeping the radio awake in a pocket.
 */
export function runOnChurchPc(tunnel: Tunnel, church: ChurchBinding): void {
  installTunnel(tunnel, WEB_APP_API_ORIGIN)
  let asleep = false
  const stopWatching = onPhoneSleep({
    sleep: () => {
      asleep = true
      tunnel.close()
    },
    wake: () => {},
  })
  tunnel.onClose(async () => {
    stopWatching()
    setTunnelOpen(false)
    if (asleep) await untilShown()
    const next =
      (await connectToPc(church, RECONNECT_MS)) ??
      (await whileTextWaits(church))
    if (next) {
      logger.info('Connected to the church computer again')
      runOnChurchPc(next, church)
      return
    }
    logger.info('The church computer is off: starting over without it')
    startOverWithoutPc()
  })
}
