import { createSocket } from 'node:dgram'

/** Throws, saying so plainly, when another program holds the ingest's UDP port. */
export function assertUdpPortFree(port: number, host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const probe = createSocket(host.includes(':') ? 'udp6' : 'udp4')
    probe.once('error', (error: NodeJS.ErrnoException) => {
      probe.close()
      reject(
        new Error(
          error.code === 'EADDRINUSE'
            ? `Port ${port} is used by another program: pick another port in Livestream › Stream source`
            : `Port ${port} cannot be opened: ${error.message}`,
        ),
      )
    })
    probe.bind(port, host, () => probe.close(() => resolve()))
  })
}
