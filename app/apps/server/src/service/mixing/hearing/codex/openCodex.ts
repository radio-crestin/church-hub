import { tmpdir } from 'node:os'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'

import { agentSearchPath } from '../../agents/cli/agentSearchPath'
import { findAgentProgram } from '../../agents/cli/findAgentProgram'
import { mixingLogger } from '../../logger'
import { endProcessTree } from '../../terminals/stream/endProcessTree'

interface RpcLine {
  id?: number
  method?: string
  params?: Record<string, unknown>
  result?: unknown
  error?: { message?: string }
}

export interface Codex {
  request<T>(method: string, params?: object): Promise<T>
  /** What Codex reports by itself (`turn/completed`); one listener. */
  onEvent(
    listener: (method: string, params: Record<string, unknown>) => void,
  ): void
  /** Settles when it ends by itself: a request still waiting fails with it. */
  close(): void
}

/** Never a key: Codex listens with the account signed in there, so one in this computer's environment isn't passed on. */
const KEYS = ['OPENAI_API_KEY', 'CODEX_API_KEY', 'OPENAI_BASE_URL']

/** How long ending it may take before it is killed (ms). */
const END_GRACE_MS = 300

/**
 * This computer's Codex, run for one short piece of work (`codex app-server`, JSON-RPC over stdio) and closed after
 * it: nothing of it stays while no agent listens. Null when it isn't installed.
 */
export async function openCodex(signal?: AbortSignal): Promise<Codex | null> {
  const program = findAgentProgram('codex')
  if (!program) return null
  const env = Object.fromEntries(
    Object.entries({ ...process.env, PATH: agentSearchPath() }).filter(
      ([name]) => !KEYS.includes(name.toUpperCase()),
    ),
  )
  const proc = Bun.spawn([program, 'app-server'], {
    cwd: tmpdir(),
    env,
    stdin: 'pipe',
    stdout: 'pipe',
    stderr: 'ignore',
    windowsHide: true,
    // Its own group on macOS and Linux, so ending it ends what it started.
    detached: process.platform !== 'win32',
  })
  let nextId = 1
  let listener: Parameters<Codex['onEvent']>[0] = () => {}
  const waiting = new Map<
    number,
    { resolve: (value: never) => void; reject: (error: Error) => void }
  >()
  const write = (line: object) => {
    proc.stdin.write(`${JSON.stringify(line)}\n`)
    proc.stdin.flush()
  }
  const close = () => {
    signal?.removeEventListener('abort', close)
    for (const { reject } of waiting.values()) {
      reject(new Error('Codex ended before it answered'))
    }
    waiting.clear()
    listener('closed', {})
    if (proc.exitCode === null) {
      endProcessTree(proc, () => {}, END_GRACE_MS).catch((error) =>
        mixingLogger.warn('Ending Codex failed', { error: String(error) }),
      )
    }
  }
  const codex: Codex = {
    request: (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = nextId++
        waiting.set(id, { resolve, reject })
        write({ id, method, params })
      }),
    onEvent: (next) => {
      listener = next
    },
    close,
  }
  createInterface({
    input: Readable.fromWeb(proc.stdout as never),
  }).on('line', (text) => {
    if (!text.startsWith('{')) return
    const line = JSON.parse(text) as RpcLine
    if (line.method && line.id !== undefined) {
      // It asks to run something: a listener does nothing but listen.
      write({ id: line.id, error: { code: -32601, message: 'Not here' } })
    } else if (line.method) {
      listener(line.method, line.params ?? {})
    } else if (line.id !== undefined) {
      const reply = waiting.get(line.id)
      waiting.delete(line.id)
      if (line.error) reply?.reject(new Error(line.error.message ?? 'refused'))
      else reply?.resolve(line.result as never)
    }
  })
  void proc.exited.then(close)
  signal?.addEventListener('abort', close)
  if (signal?.aborted) close()
  try {
    await codex.request('initialize', {
      clientInfo: { name: 'church-hub', title: 'Church Hub', version: '1' },
      // For `environments` in thread/start: a thread with no computer to act on.
      capabilities: { experimentalApi: true },
    })
    write({ method: 'initialized' })
  } catch (error) {
    close()
    throw error
  }
  return codex
}
