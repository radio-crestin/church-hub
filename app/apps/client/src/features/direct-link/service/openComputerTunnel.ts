import type { Tunnel } from '~/features/remote-access/tunnel/createTunnel'
import { openTunnel } from '~/features/remote-access/tunnel/openTunnel'
import { openDirectTunnel } from './openDirectTunnel'
import type { ComputerWays } from '../types'

/** On the church network the direct way is there well within this. */
const HEAD_START_MS = 400

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * The church computer, encrypted, by whichever way is there first: directly
 * on its own network (with or without internet), or introduced by the relay
 * from anywhere. Either way it is the computer whose certificate this device
 * knows (`link`), or no connection. Throws once neither is there.
 * `introduce` opens the relay's way (openTunnel).
 */
export async function openComputerTunnel(
  { link, relay }: ComputerWays,
  introduce: typeof openTunnel = openTunnel,
): Promise<Tunnel> {
  if (!link) {
    if (!relay) throw new Error('No way to the computer is known')
    return introduce(relay)
  }
  const direct = openDirectTunnel(link)
  if (!relay) return direct
  const introduced = Promise.race([
    direct.catch(() => {}),
    sleep(HEAD_START_MS),
  ]).then(() => introduce(relay, link.fingerprint))
  const ways = [direct, introduced]
  const first = await Promise.any(ways).catch((error: AggregateError) => {
    throw error.errors.at(-1)
  })
  for (const way of ways) {
    void way
      .then((tunnel) => tunnel !== first && tunnel.close())
      .catch(() => {})
  }
  return first
}
