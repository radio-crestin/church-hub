/**
 * The church PC's side of the WebRTC load test (run.ts starts it): this
 * server's own listener and phone peers (live-translation/stream.ts,
 * remote-access/answerTunnelOffer.ts), answering offers posted straight to
 * it (the relay costs the PC nothing). Translated audio goes out as the
 * engine sends it: 24 kHz mono PCM16, 100 ms at a time; phones' tunnels
 * reach a stand-in API that answers ~2 KB of JSON.
 *
 *   bun scripts/webrtc-load/pcSide.ts <port>
 */
import {
  broadcastAudioForTarget,
  handleListenerOffer,
  setAvailableLanguages,
} from '../../src/service/live-translation/stream'
import { answerTunnelOffer } from '../../src/service/remote-access/answerTunnelOffer'
import { registerRemoteAccessListener } from '../../src/service/remote-access/remoteAccessListener'

const port = Number(process.argv[2])
const TARGET = 'en-1'

const songs = Array.from({ length: 40 }, (_, id) => ({
  id,
  title: `Song title number ${id}`,
}))
const api = Bun.serve({
  port: 0,
  hostname: '127.0.0.1',
  fetch: () => Response.json({ data: songs }),
})
registerRemoteAccessListener(api.port as number)

setAvailableLanguages([{ targetId: TARGET, code: 'en' }])
const chunk = Buffer.alloc(4800)
for (let i = 0; i < chunk.length; i += 2) {
  chunk.writeInt16LE(Math.round(8000 * Math.sin(i / 20)), i)
}
setInterval(() => broadcastAudioForTarget(TARGET, chunk), 100)

Bun.serve({
  port,
  hostname: '127.0.0.1',
  async fetch(req) {
    const { kind, offer } = (await req.json()) as {
      kind: 'listener' | 'phone'
      offer: string
    }
    const answer =
      kind === 'listener'
        ? (await handleListenerOffer(offer)).answer
        : await answerTunnelOffer(offer)
    return Response.json({ answer })
  },
})
process.stdout.write('pc-ready\n')
