// Codex's ear in the stand-in `codex app-server`: who is signed in, which
// models take sound, the ChatGPT sign-in, and a thread that hears one clip.
// What it is comes from `codex-ear.json` beside the stand-in (fake-agents.ts'
// setFakeCodexEar): `account` ('chatgpt', 'apiKey' or null), `audio` (a model
// that takes it in), `refuses` (what OpenAI answers instead of hearing) and
// `says`. Each clip it gets goes in `codex-heard.jsonl`, with its thread and
// the names of the keys in its environment.
import {
  appendFileSync,
  existsSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

const THREAD = 'ear-thread'
const KEYS = ['OPENAI_API_KEY', 'CODEX_API_KEY', 'OPENAI_BASE_URL']

export class FakeEar {
  constructor(dir, out) {
    this.dir = dir
    this.out = out
    this.thread = null
  }

  setting() {
    const file = join(this.dir, 'codex-ear.json')
    return {
      account: 'chatgpt',
      audio: true,
      refuses: null,
      says: 'Codex: warm, a little boxy.',
      ...(existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}),
    }
  }

  /** Whether the message was the ear's to answer. */
  answers({ id, method, params }) {
    const reply = (result) => {
      this.out({ id, result })
      return true
    }
    const { account, audio } = this.setting()
    switch (method) {
      case 'account/read':
        return reply({ account: account ? { type: account } : null })
      case 'model/list':
        return reply({
          data: [
            { model: 'gpt-e2e-text', inputModalities: ['text', 'image'] },
            ...(audio
              ? [{ model: 'gpt-e2e-ear', inputModalities: ['text', 'audio'] }]
              : []),
          ],
        })
      case 'config/read':
        return reply({
          config: { mcp_servers: { 'church-hub': {}, mail: {} } },
        })
      case 'account/login/start':
        this.waitForSignIn()
        return reply({
          type: 'chatgpt',
          authUrl: 'https://auth.openai.test/codex-sign-in',
        })
      case 'thread/start':
        if (!params.ephemeral) return false
        this.thread = params
        return reply({ thread: { id: THREAD } })
      case 'turn/start':
        if (params.threadId !== THREAD) return false
        reply({ turn: { id: 'ear-turn' } })
        this.hear(params.input)
        return true
      default:
        return false
    }
  }

  /** The person signs in on the page Codex opened: `codex-signs-in` appears. */
  waitForSignIn() {
    const timer = setInterval(() => {
      if (!existsSync(join(this.dir, 'codex-signs-in'))) return
      clearInterval(timer)
      writeFileSync(
        join(this.dir, 'codex-ear.json'),
        JSON.stringify({ ...this.setting(), account: 'chatgpt' }),
      )
      this.out({
        method: 'account/login/completed',
        params: { success: true },
      })
    }, 50)
  }

  hear(input) {
    const { refuses, says } = this.setting()
    const clip = input.find((part) => part.type === 'localAudio')
    appendFileSync(
      join(this.dir, 'codex-heard.jsonl'),
      `${JSON.stringify({
        thread: this.thread,
        text: input.find((part) => part.type === 'text')?.text,
        bytes: clip ? statSync(clip.path).size : 0,
        keys: KEYS.filter((name) => process.env[name] !== undefined),
      })}\n`,
    )
    if (!refuses) {
      this.out({
        method: 'item/completed',
        params: { item: { type: 'agentMessage', text: says } },
      })
    }
    this.out({
      method: 'turn/completed',
      params: {
        turn: refuses
          ? { status: 'failed', error: { message: refuses } }
          : { status: 'completed' },
      },
    })
  }
}
