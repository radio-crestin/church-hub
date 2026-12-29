import { createSocket } from 'node:dgram'
import { createServer } from 'node:net'

const LOCALHOST = '127.0.0.1'

function isTcpFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createServer()
    probe.once('error', () => resolve(false))
    probe.listen(port, LOCALHOST, () => probe.close(() => resolve(true)))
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
  return (await isTcpFree(port)) && isUdpFree(port)
}
