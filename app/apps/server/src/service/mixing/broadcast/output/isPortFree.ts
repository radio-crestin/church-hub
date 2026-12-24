import { createSocket } from 'node:dgram'
import { createServer } from 'node:net'

const LOCALHOST = '127.0.0.1'

/** Binds `port` (0: any free one) on 127.0.0.1 for a moment, for TCP: the one it got, or null when it is taken. */
export function bindTcp(port: number): Promise<number | null> {
  return new Promise((resolve) => {
    const probe = createServer()
    probe.once('error', () => resolve(null))
    probe.listen(port, LOCALHOST, () => {
      const address = probe.address()
      const bound = typeof address === 'object' && address ? address.port : null
      probe.close(() => resolve(bound))
    })
  })
}

function isUdpFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createSocket('udp4')
    probe.once('error', () => probe.close(() => resolve(false)))
    probe.bind(port, LOCALHOST, () => probe.close(() => resolve(true)))
  })
}

/** Whether the feed can have `port`: OBS's is TCP, the relay's UDP. */
export async function isPortFree(port: number): Promise<boolean> {
  return (await bindTcp(port)) !== null && isUdpFree(port)
}
