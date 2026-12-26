import dgram from 'node:dgram'
import type { AddressInfo } from 'node:net'
import {
  decodeOscMessage,
  encodeOscMessage,
  type OscArg,
} from '@church-hub/mixer-osc'

/** An X32 on the network, as far as connecting to it asks. */
export async function startFakeX32() {
  const socket = dgram.createSocket('udp4')
  socket.on('message', (data, from) => {
    const message = decodeOscMessage(data)
    if (message?.address !== '/info') return
    const info: OscArg[] = ['V2.07', 'osc-server', 'X32', '4.06']
    socket.send(encodeOscMessage('/info', info), from.port, from.address)
  })
  await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve))
  return {
    port: (socket.address() as AddressInfo).port,
    close: () => new Promise<void>((resolve) => socket.close(() => resolve())),
  }
}
