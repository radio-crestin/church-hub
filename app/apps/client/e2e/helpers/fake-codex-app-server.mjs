// A stand-in for `codex app-server` (JSON-RPC over stdio), run by
// fake-agents.ts' `codex` under Node. It keeps each thread/start's params in
// `codex-threads.jsonl` beside it (the permission mode goes with the thread)
// and answers each turn from a word in it:
// - "ask": a command that needs approval (item/commandExecution/requestApproval);
// - anything else: an agent message, streamed in two deltas.
// Each thread/resume's params go in `codex-resumes.jsonl`; with a
// `codex-signed-out` file beside it, a thread can't start, as when Codex
// isn't signed in.
import { appendFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const dir =
  process.env.FAKE_AGENTS_BIN ?? dirname(fileURLToPath(import.meta.url))
const log = join(dir, 'codex-threads.jsonl')
const resumes = join(dir, 'codex-resumes.jsonl')
const signedOut = () => existsSync(join(dir, 'codex-signed-out'))
const out = (message) => process.stdout.write(`${JSON.stringify(message)}\n`)
const notify = (method, params) => out({ method, params })

let n = 0
const id = (prefix) => `${prefix}-${n++}`
const threadId = '019a0000-0000-7000-8000-000000000042'
const waiting = new Map()

async function turn(text) {
  const turnId = id('turn')
  notify('turn/started', { threadId, turn: { id: turnId } })
  if (/\bask\b/.test(text)) {
    const itemId = id('cmd')
    const item = {
      id: itemId,
      type: 'commandExecution',
      command: 'echo church-42',
      status: 'inProgress',
    }
    notify('item/started', { threadId, turnId, item })
    const requestId = 900 + n++
    const decision = await new Promise((resolve) => {
      waiting.set(requestId, resolve)
      out({
        id: requestId,
        method: 'item/commandExecution/requestApproval',
        params: { threadId, turnId, itemId, command: 'echo church-42' },
      })
    })
    const accepted = decision === 'accept' || decision === 'acceptForSession'
    notify('item/completed', {
      threadId,
      turnId,
      item: {
        ...item,
        status: accepted ? 'completed' : 'declined',
        aggregatedOutput: accepted ? 'church-42\n' : '',
      },
    })
  } else {
    const itemId = id('msg')
    notify('item/started', {
      threadId,
      turnId,
      item: { id: itemId, type: 'agentMessage', text: '' },
    })
    notify('item/agentMessage/delta', {
      threadId,
      turnId,
      itemId,
      delta: 'Codex heard: ',
    })
    notify('item/agentMessage/delta', { threadId, turnId, itemId, delta: text })
    notify('item/completed', {
      threadId,
      turnId,
      item: { id: itemId, type: 'agentMessage', text: `Codex heard: ${text}` },
    })
  }
  notify('turn/completed', {
    threadId,
    turn: { id: turnId, status: 'completed' },
  })
}

createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const message = JSON.parse(line)
  if (message.method === undefined && waiting.has(message.id)) {
    waiting.get(message.id)(message.result?.decision)
    waiting.delete(message.id)
    return
  }
  switch (message.method) {
    case 'initialize':
      out({ id: message.id, result: { userAgent: 'fake-codex' } })
      return
    case 'thread/start':
      if (signedOut()) {
        out({
          id: message.id,
          error: { code: -32000, message: 'Not signed in: run codex login' },
        })
        return
      }
      appendFileSync(log, `${JSON.stringify(message.params)}\n`)
      out({ id: message.id, result: { thread: { id: threadId } } })
      return
    case 'thread/resume':
      appendFileSync(resumes, `${JSON.stringify(message.params)}\n`)
      out({
        id: message.id,
        result: { thread: { id: message.params.threadId } },
      })
      return
    case 'turn/start': {
      const text =
        message.params.input.find((part) => part.type === 'text')?.text ?? ''
      out({ id: message.id, result: { turn: { id: 'pending' } } })
      void turn(text)
      return
    }
  }
})
