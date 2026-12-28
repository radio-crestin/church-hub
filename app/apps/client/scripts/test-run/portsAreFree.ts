import { createServer } from 'node:net'

import { PORTS_PER_SERVER } from '../../e2e/helpers/server-ports'

/** The ports an ExtraServer of a worker's spec takes, past its own (extra-server.ts). */
const EXTRA_SERVER_OFFSETS = [600, 601]

const portIsFree = (port: number) =>
  new Promise<boolean>((resolve) => {
    const probe = createServer()
    probe.once('error', () => resolve(false))
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(true)))
  })

/** Whether nothing listens on any port of the test server that starts at `first`. */
export async function portsAreFree(first: number): Promise<boolean> {
  const ports = [
    ...Array.from({ length: PORTS_PER_SERVER }, (_, i) => first + i),
    ...EXTRA_SERVER_OFFSETS.map((offset) => first + offset),
  ]
  return (await Promise.all(ports.map(portIsFree))).every(Boolean)
}
