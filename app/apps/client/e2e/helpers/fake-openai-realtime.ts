import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { type WebSocket, WebSocketServer } from 'ws'

/** Loaded into a spec's server, it takes OpenAI's Realtime connections to `env`'s address. */
export const OPENAI_REALTIME_PRELOAD = fileURLToPath(
  new URL('./fake-openai-realtime.preload.ts', import.meta.url),
)

/** OpenAI's Realtime API (24 kHz, 16-bit, mono), as far as live translation uses it. */
export interface FakeOpenAiRealtime {
  env: Record<string, string>
  /** Seconds of sound the open session was sent, and its loudest sample (0 to 1). */
  heard: () => { seconds: number; peak: number }
  /** Says a second of a 440 Hz tone, with its text. */
  speak: (text: string) => void
  close: () => Promise<void>
}

const RATE = 24_000

export async function startFakeOpenAiRealtime(): Promise<FakeOpenAiRealtime> {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' })
  await new Promise((resolve) => server.once('listening', resolve))
  let session: WebSocket | undefined
  let samples = 0
  let peak = 0

  const send = (message: unknown) => session?.send(JSON.stringify(message))

  server.on('connection', (socket) => {
    session = socket
    samples = 0
    peak = 0
    socket.on('message', (raw) => {
      const message = JSON.parse(raw.toString())
      if (message.type !== 'input_audio_buffer.append') return
      const pcm = Buffer.from(message.audio, 'base64')
      samples += pcm.length / 2
      for (let i = 0; i < pcm.length; i += 2) {
        peak = Math.max(peak, Math.abs(pcm.readInt16LE(i)) / 32768)
      }
    })
    send({ type: 'session.created' })
  })

  return {
    env: {
      FAKE_OPENAI_REALTIME: `ws://127.0.0.1:${(server.address() as AddressInfo).port}`,
    },
    heard: () => ({ seconds: samples / RATE, peak }),
    speak: (text) => {
      const tone = Buffer.alloc(RATE * 2)
      for (let i = 0; i < RATE; i++) {
        tone.writeInt16LE(
          Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / RATE)),
          i * 2,
        )
      }
      send({ type: 'response.output_audio_transcript.delta', delta: text })
      send({
        type: 'response.output_audio.delta',
        delta: tone.toString('base64'),
      })
      send({ type: 'response.done' })
    },
    close: () => {
      for (const client of server.clients) client.terminate()
      return new Promise((resolve) => server.close(() => resolve()))
    },
  }
}
