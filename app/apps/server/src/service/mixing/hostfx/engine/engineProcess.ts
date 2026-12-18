import type { Subprocess } from 'bun'

import { engineBinaryPath } from './engineBinaryPath'
import type { EngineLine, EngineRequest } from './types'
import { mixingLogger } from '../../logger'

/** How long one action may take: a ping captures about 2 s. */
const CALL_TIMEOUT_MS = 15_000

interface Pending {
  resolve: (result: unknown) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

let child: Subprocess<'pipe', 'pipe', 'pipe'> | null = null
let nextId = 1
const pending = new Map<number, Pending>()

function settle(line: EngineLine): void {
  if ('event' in line) {
    mixingLogger.debug('Host FX engine event', line.event)
    return
  }
  const call = pending.get(line.id)
  if (!call) return
  pending.delete(line.id)
  clearTimeout(call.timer)
  if ('error' in line) {
    const { error } = line
    call.reject(new Error(typeof error === 'string' ? error : error.message))
  } else call.resolve(line.result)
}

/** Each chunk the stream gives, until it ends. */
async function eachChunk(
  stream: ReadableStream<Uint8Array>,
  take: (chunk: Uint8Array) => void,
): Promise<void> {
  const reader = stream.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    take(value)
  }
}

async function readLines(stream: ReadableStream<Uint8Array>): Promise<void> {
  const decoder = new TextDecoder()
  let buffer = ''
  await eachChunk(stream, (chunk) => {
    buffer += decoder.decode(chunk, { stream: true })
    let newline = buffer.indexOf('\n')
    while (newline >= 0) {
      const text = buffer.slice(0, newline).trim()
      buffer = buffer.slice(newline + 1)
      if (text) {
        try {
          settle(JSON.parse(text) as EngineLine)
        } catch (error) {
          mixingLogger.warn('Host FX engine: a line that is not JSON', {
            text,
            error: String(error),
          })
        }
      }
      newline = buffer.indexOf('\n')
    }
  })
}

function logErrors(stream: ReadableStream<Uint8Array>): Promise<void> {
  return eachChunk(stream, (chunk) =>
    mixingLogger.debug(
      'Host FX engine stderr',
      new TextDecoder().decode(chunk),
    ),
  )
}

function failPending(error: Error): void {
  for (const [id, call] of pending) {
    clearTimeout(call.timer)
    call.reject(error)
    pending.delete(id)
  }
}

function start(): Subprocess<'pipe', 'pipe', 'pipe'> {
  const path = engineBinaryPath()
  mixingLogger.info('Starting the Host FX audio engine', { path })
  const proc = Bun.spawn([path], {
    stdin: 'pipe',
    stdout: 'pipe',
    stderr: 'pipe',
  })
  readLines(proc.stdout).catch((error) =>
    mixingLogger.error('Host FX engine: reading its answers failed', {
      error: String(error),
    }),
  )
  logErrors(proc.stderr).catch(() => {})
  proc.exited.then((code) => {
    if (child === proc) child = null
    mixingLogger.info('The Host FX audio engine stopped', { code })
    failPending(new Error(`The audio engine stopped (exit code ${code})`))
  })
  return proc
}

/** Sends one action to the audio daemon (started on the first call) and waits for its answer. */
export function sendToEngine(action: string, args: unknown): Promise<unknown> {
  child ??= start()
  const proc = child
  const id = nextId++
  const request: EngineRequest = { id, action, args }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error(`The audio engine didn't answer ${action} in time`))
    }, CALL_TIMEOUT_MS)
    pending.set(id, { resolve, reject, timer })
    proc.stdin.write(`${JSON.stringify(request)}\n`)
    proc.stdin.flush()
  })
}

/** Stops the daemon: no slot is active any more. */
export function stopEngine(): void {
  const proc = child
  if (!proc) return
  child = null
  proc.stdin.end()
  proc.kill()
}
