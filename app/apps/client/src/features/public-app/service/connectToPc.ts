import { openComputerTunnel } from '~/features/direct-link/service/openComputerTunnel'
import { readLinkNow } from '~/features/direct-link/service/readLinkNow'
import {
  openTunnel,
  type RemotePairing,
  roomAnnounced,
  type Tunnel,
  tunnelFetch,
} from '~/features/remote-access'
import { setStoredUserToken } from '~/service/api-url'
import { createLogger } from '~/utils/logger'
import { settleWithin } from '~/utils/settleWithin'
import { timeJoinStep } from '~/utils/timeJoinStep'
import { type ChurchBinding, noteDirectLink } from './churchBinding'
import { deviceLogin } from './deviceLogin'

const logger = createLogger('public-app')

/**
 * Connecting and signing in take a few seconds; past this the PC counts as
 * unreachable, whatever step still waits (a phone's own timeouts may not end
 * every one), so a join page never says "Connecting…" for ever.
 */
const CONNECT_MS = 45_000

/** Rejects once the relay says the PC's room isn't open; else never settles. */
async function roomClosed({ relay, room }: RemotePairing): Promise<never> {
  if ((await roomAnnounced(relay, room)) === false) {
    throw new Error('The church computer has not announced itself')
  }
  return new Promise<never>(() => {})
}

/** Where the church's PC answers, and the device it knows. */
type PcBinding = Pick<
  ChurchBinding,
  'pcSignalId' | 'relayUrl' | 'token' | 'churchId' | 'link'
>

/**
 * The tunnel to the PC, or a failure as soon as the relay says its room
 * isn't open (remote access off, or the PC gone), instead of waiting out
 * the connection. The relay's answer only ever cuts the wait short: a slow,
 * failed or unknown one leaves the connection to itself.
 */
async function openWhileAnnounced(
  pairing: RemotePairing,
  fingerprint?: string,
): Promise<Tunnel> {
  const opening = openTunnel(pairing, fingerprint)
  try {
    return await Promise.race([opening, roomClosed(pairing)])
  } catch (error) {
    opening.then((tunnel) => tunnel.close()).catch(() => {})
    throw error
  }
}

/**
 * Connects this phone to its church's PC over WebRTC (T-174), signaled in
 * the PC's room on the relay (the join link's `p`), and signs in there as
 * the device's user (kept as the stored user token, sent as X-User-Auth).
 * Null when the PC isn't there (off, or remote access off) or refuses the
 * device: the app then reads the cloud.
 */
export async function connectToPc(
  binding: PcBinding,
  withinMs = CONNECT_MS,
): Promise<Tunnel | null> {
  const connected = await signInOnPc(binding, withinMs)
  if (!connected) return null
  setStoredUserToken(connected.userToken)
  return connected.tunnel
}

/**
 * Whether the church's PC lets this phone in, asked while the app runs on
 * the phone's own copy: nothing of it changes.
 */
export async function pcLetsIn(
  binding: PcBinding,
  withinMs = CONNECT_MS,
): Promise<boolean> {
  const connected = await signInOnPc(binding, withinMs)
  connected?.tunnel.close()
  return connected !== null
}

/** A tunnel to the PC, and whom it signs this device in as (X-User-Auth). */
interface PcConnection {
  tunnel: Tunnel
  userToken: string
}

async function signInOnPc(
  binding: PcBinding,
  withinMs: number,
): Promise<PcConnection | null> {
  if (!binding.pcSignalId) return null
  const connecting = openAndSignIn(binding.pcSignalId, binding)
  const connected = await settleWithin(connecting, withinMs, 'late' as const)
  if (connected !== 'late') return connected
  logger.warn('The church computer did not connect in time')
  // Past the deadline the page says the PC can't be reached; a tunnel that
  // opens only after it is closed, never left half used.
  void connecting.then((late) => late?.tunnel.close())
  return null
}

/** Keeps how to call the PC on its own network, for a day with no internet. */
async function rememberLink(
  tunnel: Tunnel,
  userToken: string,
  churchId: string,
): Promise<void> {
  try {
    const { link } = await readLinkNow(tunnel, userToken)
    if (link) noteDirectLink(churchId, link)
  } catch (error) {
    logger.info('The church computer gave no direct way', error)
  }
}

/** The connection to the PC in `room`, signed in as the device's user; null when either fails. */
async function openAndSignIn(
  room: string,
  binding: PcBinding,
): Promise<PcConnection | null> {
  let tunnel: Tunnel
  try {
    tunnel = await timeJoinStep('tunnel open', () =>
      openComputerTunnel(
        {
          link: binding.link ?? null,
          relay: { relay: binding.relayUrl, room },
        },
        openWhileAnnounced,
      ),
    )
  } catch (error) {
    logger.info('The church computer is not reachable over WebRTC', error)
    return null
  }
  try {
    const send = (request: Request) => tunnelFetch(tunnel, request, null)
    const userToken = await timeJoinStep('signed in on the computer', () =>
      deviceLogin(send, binding.token),
    )
    void rememberLink(tunnel, userToken, binding.churchId)
    return { tunnel, userToken }
  } catch (error) {
    logger.warn('The church computer refused this device', error)
    tunnel.close()
    return null
  }
}
