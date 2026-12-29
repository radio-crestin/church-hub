import dgram from 'node:dgram'
import type { AddressInfo } from 'node:net'
import {
  blankScene,
  decodeOscMessage,
  encodeOscMessage,
  formatScnLine,
  getSceneSchema,
  humanToScnToken,
  type OscArg,
  parseScene,
} from '@church-hub/mixer-osc'

/** What it says when a search (`/xinfo`) or a connection (`/info`) asks. */
const ANSWERS: Record<string, OscArg[]> = {
  '/info': ['V2.07', 'osc-server', 'X32', '4.06'],
  '/xinfo': ['127.0.0.1', 'Hall desk', 'X32RACK', '4.06'],
}
/** `/xremote` lasts 10 s. */
const REMOTE_MS = 10_000

export interface FakeX32 {
  port: number
  /** Someone moves a channel's fader on the desk (from -10 dB up). */
  moveFader(channel: number, db: number): void
  /** How many apps follow its changes now. */
  followers(): number
  /** Told of each node read (`ch/01/mix`): its line, taken before, goes out once this settles. */
  onRead: ((node: string) => void | Promise<void>) | null
  close(): Promise<void>
}

/**
 * An X32 on the network, as far as finding it, connecting to it, reading it
 * (`/node`) and following its faders (`/xremote`) ask.
 */
export async function startFakeX32(port = 0): Promise<FakeX32> {
  const socket = dgram.createSocket('udp4')
  const scene = parseScene(blankScene('x32'))
  const schema = getSceneSchema('x32')
  const followers = new Map<string, { to: dgram.RemoteInfo; until: number }>()
  const send = (to: dgram.RemoteInfo, address: string, args: OscArg[]) =>
    socket.send(encodeOscMessage(address, args), to.port, to.address)

  socket.on('message', async (data, from) => {
    const message = decodeOscMessage(data)
    if (!message) return
    const { address, args } = message
    const answer = ANSWERS[address]
    if (answer) return send(from, address, answer)
    if (address === '/xremote') {
      const until = Date.now() + REMOTE_MS
      followers.set(`${from.address}:${from.port}`, { to: from, until })
    }
    const node = String(args[0] ?? '')
    const values = address === '/node' && scene.get(`/${node}`)
    if (!values) return
    const line = `${formatScnLine({ node: `/${node}`, values })}\n`
    if (desk.onRead) await desk.onRead(node)
    send(from, 'node', [line])
  })
  await new Promise<void>((resolve) => socket.bind(port, '127.0.0.1', resolve))

  const desk: FakeX32 = {
    port: (socket.address() as AddressInfo).port,
    moveFader(channel, db) {
      const address = `/ch/${String(channel).padStart(2, '0')}/mix/fader`
      const at = schema.locate(address)
      const meta = schema.meta(address)
      const values = at && scene.get(at.node)
      if (!values || !meta) throw new Error(`The X32 has no ${address}`)
      values[at.index] = humanToScnToken(db, meta)
      // From -10 dB up, a step of the fader's 0..1 is 40 dB.
      for (const { to, until } of followers.values())
        if (until > Date.now()) send(to, address, [(db + 30) / 40])
    },
    followers: () =>
      [...followers.values()].filter(({ until }) => until > Date.now()).length,
    onRead: null,
    close: () => new Promise<void>((resolve) => socket.close(() => resolve())),
  }
  return desk
}
