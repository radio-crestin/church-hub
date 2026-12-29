import dgram from 'node:dgram'
import type { AddressInfo } from 'node:net'

export interface FlakyNetwork {
  /** Where Church Hub finds the mixer, across this network. */
  port: number
  /** Everything sent while it is down is lost, both ways. */
  isDown: boolean
  /** Told of what Church Hub sends (`/xremote`), before it goes on. */
  onSent: ((address: string) => void) | null
  close(): Promise<void>
}

async function openSocket() {
  const socket = dgram.createSocket('udp4')
  await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve))
  return socket
}

/** The network between Church Hub and an X32 or X Air (UDP), which a test can take down. */
export async function startFlakyNetwork(
  mixerPort: number,
): Promise<FlakyNetwork> {
  const front = await openSocket()
  const back = await openSocket()
  let app: dgram.RemoteInfo | null = null
  const network: FlakyNetwork = {
    port: (front.address() as AddressInfo).port,
    isDown: false,
    onSent: null,
    close: async () => {
      for (const socket of [front, back]) {
        await new Promise<void>((resolve) => socket.close(() => resolve()))
      }
    },
  }
  front.on('message', (packet, from) => {
    app = from
    network.onSent?.(packet.toString('latin1', 0, packet.indexOf(0)))
    if (!network.isDown) back.send(packet, mixerPort, '127.0.0.1')
  })
  back.on('message', (packet) => {
    if (!network.isDown && app) front.send(packet, app.port, app.address)
  })
  return network
}
