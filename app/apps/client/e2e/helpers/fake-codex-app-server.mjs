// A stand-in for `codex app-server` (JSON-RPC over stdio), run by
// fake-agents.ts' `codex` under Node. It keeps each thread/start's params in
// `codex-threads.jsonl` beside it (the permission mode goes with the thread)
// and answers each turn from a word in it:
// - "ask": a command that needs approval (item/commandExecution/requestApproval);
// - "install <package>": Church Hub's python_install, after a question
//   (mcpServer/elicitation/request) where the overrides say that tool asks;
// - "review": as a Mix review would, through the Church Hub MCP server its
//   `-c mcp_servers…` overrides name (with only that one server, it says
//   "strict"): pans channel 5, or proposes it where that is refused;
// - "effort": says the level that came with the turn;
// - anything else: an agent message, streamed in two deltas.
// - "hear <captureId>": calls audio_hear on track 1, then proposes a fix with
//   what was heard as the evidence.
// The `-c` overrides of each start go in `codex-overrides.jsonl`. Run by
// audio_hear or Settings › Hearing, it plays Codex's ear (FakeEar).
// Each thread/resume's params go in `codex-resumes.jsonl`; with a
// `codex-signed-out` file beside it, a thread can't start, as when Codex
// isn't signed in.
import { appendFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

import { FakeEar } from './fake-codex-ear.mjs'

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

/** The `-c` overrides Codex was started with. */
const overrides = process.argv
  .slice(2)
  .flatMap((arg, i, args) => (arg === '-c' ? [args[i + 1]] : []))
if (overrides.length > 0) {
  appendFileSync(
    join(dir, 'codex-overrides.jsonl'),
    `${JSON.stringify(overrides)}\n`,
  )
}
const ear = new FakeEar(dir, out)
/**
 * Church Hub's MCP server as Codex would read it from those overrides: the
 * whole `mcp_servers` table (a Mix review: no other server) or its keys.
 */
const church = () => {
  const strict = overrides.find((o) => o.startsWith('mcp_servers='))
  const text = strict ?? overrides.join('\n')
  // TOML strings, literal ('…') or basic ("…").
  const url = /url\s*=\s*['"]([^'"]+)['"]/.exec(text)?.[1]
  const tokenVar = /bearer_token_env_var\s*=\s*['"]([^'"]+)['"]/.exec(text)?.[1]
  return {
    strict: strict !== undefined,
    url,
    headers: {
      Authorization: `Bearer ${process.env[tokenVar] ?? ''}`,
      'X-Church-Hub-Agent': 'Codex',
    },
  }
}
const callTool = (name, input) => {
  const { url, headers } = church()
  return fetch(new URL(`/api/mixing/tools/${name}`, url), {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

/** What a Mix review does: a write, or the same as a proposal where the person approves each change. */
async function review() {
  const pan = {
    channels: [{ target: 'channel:5', pan: -20 }],
    reason: 'Pan channel 5 a little to the left',
  }
  const tried = await callTool('mixing_channels', pan)
  if (tried.ok) return 'I panned channel 5 a little to the left.'
  const proposed = await callTool('proposal_save', {
    reason: 'Pan channel 5 a little to the left',
    evidence: `mixing_channels answered ${tried.status}; strict: ${church().strict}`,
    changes: [{ target: 'channel:5', param: 'mix/pan', value: -20 }],
  })
  return proposed.ok
    ? `Church Hub refused my write (${tried.status}), so I proposed it instead.`
    : `proposal_save failed: ${await proposed.text()}`
}

/** audio_hear, and a proposal with what was heard as the evidence. */
async function hear(captureId) {
  const res = await callTool('audio_hear', {
    captureId,
    track: 1,
    question: 'Is it muddy?',
    seconds: 3,
  })
  if (!res.ok) return `audio_hear was refused (${res.status}).`
  const { data } = await res.json()
  const proposed = await callTool('proposal_save', {
    reason: 'Cut the low mids on channel 1',
    evidence: `Heard ${data.heard}: ${data.answer}`,
    changes: [{ target: 'channel:1', param: 'mix/pan', value: -10 }],
  })
  return proposed.ok
    ? `I heard it through ${data.heard} and proposed a fix.`
    : `proposal_save failed: ${await proposed.text()}`
}

/** python_install, asked about first as Codex 0.180.0 does when its approval_mode is `prompt`. */
async function install(name, turnId) {
  if (
    !/python_install\s*=\s*\{\s*approval_mode\s*=\s*'prompt'/.test(
      overrides.join('\n'),
    )
  )
    return 'It is being installed.'
  const requestId = 900 + n++
  const result = await new Promise((resolve) => {
    waiting.set(requestId, resolve)
    out({
      id: requestId,
      method: 'mcpServer/elicitation/request',
      params: {
        threadId,
        turnId,
        serverName: 'church-hub',
        environmentId: null,
        mode: 'form',
        message:
          'Allow the church-hub MCP server to run tool "python_install"?',
        requestedSchema: { type: 'object', properties: {} },
        _meta: {
          codex_approval_kind: 'mcp_tool_call',
          tool_params: { packages: [name] },
        },
      },
    })
  })
  return result?.action === 'accept'
    ? 'It is being installed.'
    : "Then I won't install it."
}

async function turn(text, turnId, effort) {
  notify('turn/started', { threadId, turn: { id: turnId } })
  // "review" first: a Mix review's prompt also asks with ask_user.
  if (/\bask\b/.test(text) && !/\breview\b/.test(text)) {
    const itemId = id('cmd')
    const item = {
      id: itemId,
      type: 'commandExecution',
      command: 'echo church-42',
      status: 'inProgress',
    }
    notify('item/started', { threadId, turnId, item })
    const requestId = 900 + n++
    const { decision } = await new Promise((resolve) => {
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
    const hearing = /\bhear (cap-[\w-]+)/.exec(text)
    const adding = /\binstall (\S+)/.exec(text)
    const reply = adding
      ? await install(adding[1], turnId)
      : hearing
        ? await hear(hearing[1])
        : /\breview\b/.test(text)
          ? await review()
          : null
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
    const said = reply ?? (/\beffort\b/.test(text) ? `Effort: ${effort}` : text)
    notify('item/agentMessage/delta', { threadId, turnId, itemId, delta: said })
    notify('item/completed', {
      threadId,
      turnId,
      item: { id: itemId, type: 'agentMessage', text: `Codex heard: ${said}` },
    })
  }
  notify('turn/completed', {
    threadId,
    turn: { id: turnId, status: 'completed' },
  })
}

/** The threads that run here: a turn in any other is refused, as the real one does. */
const loaded = new Set()
createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const message = JSON.parse(line)
  if (message.method === undefined && waiting.has(message.id)) {
    waiting.get(message.id)(message.result ?? {})
    waiting.delete(message.id)
    return
  }
  if (ear.answers(message)) return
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
      loaded.add(threadId)
      out({ id: message.id, result: { thread: { id: threadId } } })
      return
    case 'thread/resume':
      appendFileSync(resumes, `${JSON.stringify(message.params)}\n`)
      // Bringing one back takes a moment.
      setTimeout(() => {
        loaded.add(message.params.threadId)
        out({
          id: message.id,
          result: { thread: { id: message.params.threadId } },
        })
      }, 1500)
      return
    case 'turn/start': {
      if (!loaded.has(message.params.threadId)) {
        out({
          id: message.id,
          error: {
            code: -32600,
            message: `thread not found: ${message.params.threadId}`,
          },
        })
        return
      }
      const text =
        message.params.input.find((part) => part.type === 'text')?.text ?? ''
      const turnId = id('turn')
      out({ id: message.id, result: { turn: { id: turnId } } })
      void turn(text, turnId, message.params.effort)
      return
    }
  }
})
