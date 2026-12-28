import dgram from 'node:dgram'
import type { AddressInfo } from 'node:net'
import {
  decodeOscMessage,
  encodeOscMessage,
  type OscArg,
} from '@church-hub/mixer-osc'

/** What it says when a search (`/xinfo`) or a connection (`/info`) asks. */
const ANSWERS: Record<string, OscArg[]> = {
  '/info': ['V2.07', 'osc-server', 'X32', '4.06'],
  '/xinfo': ['127.0.0.1', 'Hall desk', 'X32RACK', '4.06'],
}

/** An X32 on the network, as far as finding it and connecting to it asks. */
export async function startFakeX32() {
  const socket = dgram.createSocket('udp4')
  socket.on('message', (data, from) => {
    const message = decodeOscMessage(data)
    const answer = message && ANSWERS[message.address]
    if (!answer) return
    socket.send(
      encodeOscMessage(message.address, answer),
      from.port,
      from.address,
    )
  })
  await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve))
  return {
    port: (socket.address() as AddressInfo).port,
    close: () => new Promise<void>((resolve) => socket.close(() => resolve())),
  }
}
