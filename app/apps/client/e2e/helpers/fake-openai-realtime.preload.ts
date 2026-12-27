/**
 * Loaded into a spec's server (`bun --preload`, ExtraServer's `preload`),
 * never part of the app: a WebSocket to OpenAI goes to the stand-in at
 * FAKE_OPENAI_REALTIME (fake-openai-realtime.ts).
 */
const standIn = process.env.FAKE_OPENAI_REALTIME
if (!standIn) {
  throw new Error('fake-openai-realtime.preload needs FAKE_OPENAI_REALTIME')
}

const RealWebSocket = globalThis.WebSocket
globalThis.WebSocket = new Proxy(RealWebSocket, {
  construct: (target, [url, options]) =>
    new target(
      new URL(url).hostname === 'api.openai.com' ? standIn : url,
      options,
    ),
})
