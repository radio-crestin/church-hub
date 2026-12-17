import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type ChatEnvelope,
  type ChatKey,
  newChatKey,
} from '@church-hub/chat-crypto'
import { type Browser, expect, type Page, test, webkit } from '@playwright/test'

/**
 * The chat crypto (@church-hub/chat-crypto, WebCrypto AES-GCM 256) on every
 * engine Church Hub runs on, checked once (CH-239): Chromium stands in for
 * WebView2 (Windows) and Android's WebView, WebKit for WKWebView (macOS,
 * iOS) and WebKitGTK (Linux), and Bun is the PC's server. Each encrypts a
 * message, reads every other engine's, and refuses one moved to another
 * church, message or key generation.
 */

const PACKAGE = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../packages/chat-crypto/src/index.ts',
)

interface Sealed {
  messageId: string
  envelope: ChatEnvelope
}

interface EngineInput {
  name: string
  key: ChatKey
  churchId: string
  others: Sealed[]
}

/** What each engine runs, with the package as the `ChatCrypto` global. */
async function runEngine(input: EngineInput) {
  const C = (
    globalThis as unknown as {
      ChatCrypto: typeof import('@church-hub/chat-crypto')
    }
  ).ChatCrypto
  const cryptoKey = await C.importChatKey(input.key, false)
  const messageId = `m-${input.name}`
  const own = {
    messageId,
    envelope: await C.encryptChatMessage(
      `Hello from ${input.name}, ș ț`,
      { id: input.key.id, cryptoKey },
      { churchId: input.churchId, messageId },
    ),
  }
  const read: string[] = []
  for (const { messageId, envelope } of input.others) {
    read.push(
      await C.decryptChatMessage(envelope, cryptoKey, {
        churchId: input.churchId,
        messageId,
      }),
    )
  }
  const attempt = (
    envelope: ChatEnvelope,
    churchId: string,
    messageId: string,
  ) =>
    C.decryptChatMessage(envelope, cryptoKey, { churchId, messageId }).then(
      () => 'opened',
      () => 'refused',
    )
  const refused: string[] = []
  for (const { messageId, envelope } of input.others) {
    refused.push(
      await attempt(envelope, 'another-church', messageId),
      await attempt(envelope, input.churchId, 'another-message'),
      await attempt(
        { ...envelope, kid: 'another-key-1' },
        input.churchId,
        messageId,
      ),
    )
  }
  return { own, read, refused }
}

type EngineResult = Awaited<ReturnType<typeof runEngine>>

/** The package as one browser script, setting `ChatCrypto`. */
function browserBundle(): string {
  const entry = test.info().outputPath('chat-crypto-entry.mjs')
  writeFileSync(
    entry,
    `import * as ChatCrypto from ${JSON.stringify(PACKAGE)}\nglobalThis.ChatCrypto = ChatCrypto\n`,
  )
  return execFileSync('bun', ['build', entry, '--format=iife'], {
    stdio: 'pipe',
    timeout: 60_000,
  }).toString()
}

async function inBrowser(
  page: Page,
  bundle: string,
  input: EngineInput,
): Promise<EngineResult> {
  // An https page: WebCrypto needs a secure context.
  await page.route('https://engines.test/', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  )
  await page.goto('https://engines.test/')
  await page.addScriptTag({ content: bundle })
  return page.evaluate(runEngine, input)
}

function inBun(input: EngineInput): EngineResult {
  const script = test.info().outputPath('chat-crypto-bun.mjs')
  writeFileSync(
    script,
    `import * as ChatCrypto from ${JSON.stringify(PACKAGE)}
globalThis.ChatCrypto = ChatCrypto
const runEngine = ${runEngine.toString()}
const input = JSON.parse(await Bun.stdin.text())
process.stdout.write(JSON.stringify(await runEngine(input)))
`,
  )
  return JSON.parse(
    execFileSync('bun', [script], {
      input: JSON.stringify(input),
      stdio: 'pipe',
      timeout: 60_000,
    }).toString(),
  )
}

test('chat crypto: Chromium, WebKit and Bun read each other’s messages, and refuse one moved to another church, message or key', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const key = newChatKey()
  const churchId = 'e2e-church'
  const bundle = browserBundle()
  let safari: Browser | null = null
  try {
    // Not Chromium's launch options (its LAN host rule)
    safari = await webkit.launch({ args: [] })
    const webkitPage = await safari.newPage()
    const engines: Array<[string, (input: EngineInput) => unknown]> = [
      ['chromium', (input) => inBrowser(page, bundle, input)],
      ['webkit', (input) => inBrowser(webkitPage, bundle, input)],
      ['bun', inBun],
    ]

    const sealed: Sealed[] = []
    for (const [name, run] of engines) {
      const result = (await run({
        name,
        key,
        churchId,
        others: [],
      })) as EngineResult
      sealed.push(result.own)
    }
    for (const [name, run] of engines) {
      const others = sealed.filter((one) => one.messageId !== `m-${name}`)
      const result = (await run({
        name,
        key,
        churchId,
        others,
      })) as EngineResult
      expect(result.read, name).toEqual(
        others.map((one) => `Hello from ${one.messageId.slice(2)}, ș ț`),
      )
      expect(result.refused, name).toEqual(
        others.flatMap(() => ['refused', 'refused', 'refused']),
      )
    }
  } finally {
    await safari?.close()
  }
})
