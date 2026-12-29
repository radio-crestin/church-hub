import { createSocket } from 'node:dgram'
import { createServer } from 'node:net'

const LOCALHOST = '127.0.0.1'

/** Binding a port another program has; one this user may not have tells nothing. */
const isTaken = (error: NodeJS.ErrnoException) => error.code === 'EADDRINUSE'

function isTcpTaken(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createServer()
    probe.once('error', (error) => resolve(isTaken(error)))
    probe.listen(port, LOCALHOST, () => probe.close(() => resolve(false)))
  })
}

function isUdpTaken(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createSocket('udp4')
    probe.once('error', (error) => probe.close(() => resolve(isTaken(error))))
    probe.bind(port, LOCALHOST, () => probe.close(() => resolve(false)))
  })
}

/** Whether a program on this computer plays a mix on the port: over TCP, or UDP up to v0.1.118. */
export async function isPortPlayed(port: number): Promise<boolean> {
  return (await isTcpTaken(port)) || isUdpTaken(port)
}
