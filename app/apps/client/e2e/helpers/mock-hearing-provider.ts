import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/** One request the stand-in got: its model, and the audio parts it carried. */
export interface HeardRequest {
  path: string
  authorization: string
  model: string
  audio: { format: string; bytes: number }[]
}

/**
 * A local stand-in for OpenRouter's (OpenAI-compatible) Chat Completions, so
 * audio_hear can be tested without a key or network: it keeps what each
 * request carried (the model, each `input_audio` part's format and size) and
 * answers with `reply`, the way the real API wraps a model reply.
 */
export interface MockHearingProvider {
  baseUrl: string
  requests: HeardRequest[]
  close: () => Promise<void>
}

interface ChatBody {
  model: string
  messages: {
    content:
      | string
      | { type: string; input_audio?: { data: string; format: string } }[]
  }[]
}

export async function startMockHearingProvider(
  reply: string,
): Promise<MockHearingProvider> {
  const requests: HeardRequest[] = []
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString()) as ChatBody
      requests.push({
        path: req.url ?? '',
        authorization: req.headers.authorization ?? '',
        model: body.model,
        audio: body.messages.flatMap((message) =>
          typeof message.content === 'string'
            ? []
            : message.content.flatMap((part) =>
                part.input_audio
                  ? [
                      {
                        format: part.input_audio.format,
                        bytes: Buffer.from(part.input_audio.data, 'base64')
                          .length,
                      },
                    ]
                  : [],
              ),
        ),
      })
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(
        JSON.stringify({
          id: 'chatcmpl-e2e',
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: body.model,
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: reply },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
        }),
      )
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    baseUrl: `http://127.0.0.1:${port}/api/v1`,
    requests,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
}
