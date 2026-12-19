import { createSocket } from 'node:dgram'

const LOCALHOST = '127.0.0.1'

function freeUdpPort(port = 0): Promise<number | null> {
  return new Promise((resolve) => {
    const probe = createSocket('udp4')
    probe.once('error', () => probe.close(() => resolve(null)))
    probe.bind(port, LOCALHOST, () => {
      const bound = probe.address().port
      probe.close(() => resolve(bound))
    })
  })
}

/** A port for the mix's feed whose next one (the backup's) is free too, on 127.0.0.1. */
export async function pickFeedPorts(): Promise<number> {
  for (let tries = 0; tries < 20; tries++) {
    const port = await freeUdpPort()
    if (port && port < 65_535 && (await freeUdpPort(port + 1))) return port
  }
  throw new Error('No two free UDP ports next to each other on 127.0.0.1')
}
