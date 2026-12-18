import { codexItem } from './codexItem'
import type { CodexMode } from '../../../agents/permissions/agentPermissionModes'
import type { AgentProtocol, ConversationHost } from '../AgentProtocol'
import type { ConversationAnswer } from '../types'

/** Codex's own approval policy and sandbox for each permission mode (as agentPermissionArgs' flags). */
const POLICY: Record<CodexMode, { approvalPolicy: string; sandbox: string }> = {
  'full-access': { approvalPolicy: 'never', sandbox: 'danger-full-access' },
  ask: { approvalPolicy: 'on-request', sandbox: 'workspace-write' },
}

/** The approvals Codex asks for, by method, and what the conversation names them. */
const APPROVALS: Record<string, string> = {
  'item/commandExecution/requestApproval': 'Shell',
  'item/fileChange/requestApproval': 'Edit',
  'item/permissions/requestApproval': 'Permissions',
}

interface RpcLine {
  id?: number | string
  method?: string
  params?: Record<string, unknown>
  result?: Record<string, unknown>
  error?: { message?: string }
}

export interface CodexProtocolOptions {
  cwd: string
  mode: CodexMode
  /** The thread to continue; null starts one. */
  threadId: string | null
}

/**
 * Codex through its app server (`codex app-server`, JSON-RPC over stdio):
 * a thread in the session's folder, in the permission mode Settings ›
 * Mixing › AI agents sets, each message a turn, its approvals Allow and
 * Deny, Stop an interrupt. `codex exec` can't ask, so it isn't used.
 */
export function codexProtocol(options: CodexProtocolOptions) {
  return (host: ConversationHost): AgentProtocol => {
    let nextId = 1
    let threadId = options.threadId
    let turnId: string | null = null
    /** When the turn now running was sent, for its "Done in N seconds". */
    let turnStartedAt = 0
    const replies = new Map<number, (line: RpcLine) => void>()
    const approvals = new Map<
      string,
      { rpcId: number | string; itemId: string }
    >()
    const queued: unknown[][] = []

    const request = (
      method: string,
      params: unknown,
      onReply?: (line: RpcLine) => void,
    ) => {
      const id = nextId++
      if (onReply) replies.set(id, onReply)
      host.write({ id, method, params })
    }

    const notice = (text: string) =>
      host.upsert({ id: `notice-${Date.now()}`, kind: 'notice', text })

    const startTurn = (input: unknown[]) => {
      if (!threadId) {
        queued.push(input)
        return
      }
      turnStartedAt = Date.now()
      request('turn/start', { threadId, input }, (line) => {
        const turn = line.result?.turn as { id?: string } | undefined
        turnId = turn?.id ?? null
        if (line.error) {
          notice(line.error.message ?? 'Codex refused the message')
          host.setBusy(false)
        }
      })
    }

    const onThread = (line: RpcLine) => {
      const thread = line.result?.thread as { id?: string } | undefined
      if (line.error || !thread?.id) {
        notice(line.error?.message ?? 'Codex could not start its thread')
        return
      }
      threadId = thread.id
      host.setAgentSessionId(thread.id)
      for (const input of queued.splice(0)) startTurn(input)
    }

    const cancelAll = () => {
      for (const { itemId } of approvals.values()) {
        const item = host.item(itemId)
        if (item?.kind === 'ask') host.upsert({ ...item, status: 'cancelled' })
      }
      approvals.clear()
    }

    const onServerRequest = (line: RpcLine & { id: number | string }) => {
      const name = line.method && APPROVALS[line.method]
      if (!name) {
        // Nothing here can answer it (an elicitation, a form): say so at once.
        host.write({
          id: line.id,
          error: { code: -32601, message: 'Church Hub does not answer this' },
        })
        return
      }
      const params = line.params ?? {}
      const requestId = String(line.id)
      const itemId = `ask-${requestId}`
      approvals.set(requestId, { rpcId: line.id, itemId })
      host.upsert({
        id: itemId,
        kind: 'ask',
        requestId,
        name,
        detail: String(params.command ?? params.reason ?? ''),
        canAlways: true,
        status: 'pending',
      })
    }

    const onNotification = (
      method: string,
      params: Record<string, unknown>,
    ) => {
      switch (method) {
        case 'item/started':
        case 'item/completed': {
          const item = codexItem(params.item, method === 'item/completed')
          if (item) host.upsert(item)
          return
        }
        case 'item/agentMessage/delta': {
          const id = String(params.itemId ?? '')
          const item = host.item(id)
          const delta = String(params.delta ?? '')
          host.upsert(
            item?.kind === 'text'
              ? { ...item, text: item.text + delta }
              : { id, kind: 'text', text: delta },
          )
          return
        }
        case 'turn/completed': {
          const turn = (params.turn ?? {}) as {
            id?: string
            status?: string
            error?: { message?: string } | null
          }
          const ok = turn.status === 'completed'
          host.upsert({
            id: `end-${turn.id ?? Date.now()}`,
            kind: 'end',
            ok,
            error: ok ? null : (turn.error?.message ?? 'It stopped'),
            seconds: Math.round((Date.now() - turnStartedAt) / 1000),
          })
          turnId = null
          cancelAll()
          host.setBusy(false)
          return
        }
        case 'error': {
          const error = params.error as { message?: string } | undefined
          notice(error?.message ?? String(params.message ?? 'Codex failed'))
          return
        }
      }
    }

    return {
      start: () => {
        request(
          'initialize',
          {
            clientInfo: {
              name: 'church-hub',
              title: 'Church Hub',
              version: '1',
            },
          },
          () => {
            host.write({ method: 'initialized' })
            if (threadId) request('thread/resume', { threadId }, onThread)
            else {
              request(
                'thread/start',
                { cwd: options.cwd, ...POLICY[options.mode] },
                onThread,
              )
            }
          },
        )
      },
      onLine: (text) => {
        const line = JSON.parse(text) as RpcLine
        if (line.id !== undefined && line.method) {
          onServerRequest(line as RpcLine & { id: number | string })
        } else if (line.id !== undefined) {
          const reply = replies.get(Number(line.id))
          replies.delete(Number(line.id))
          reply?.(line)
        } else if (line.method) {
          onNotification(line.method, line.params ?? {})
        }
      },
      say: (text, files) => {
        startTurn([
          { type: 'text', text },
          ...files
            .map((path) => ({ type: 'localImage', path }))
            .filter(({ path }) => /\.(png|jpe?g|gif|webp)$/i.test(path)),
          ...(files.length
            ? [
                {
                  type: 'text',
                  text: `Files I gave you:\n${files.map((path) => `- ${path}`).join('\n')}`,
                },
              ]
            : []),
        ])
        host.upsert({ id: `say-${Date.now()}`, kind: 'user', text, files })
        host.setBusy(true)
        return true
      },
      answer: (answer: ConversationAnswer) => {
        const waiting = approvals.get(answer.requestId)
        const item = waiting && host.item(waiting.itemId)
        if (!waiting || item?.kind !== 'ask' || !('allow' in answer)) {
          return false
        }
        approvals.delete(answer.requestId)
        host.write({
          id: waiting.rpcId,
          result: {
            decision: answer.allow
              ? answer.always
                ? 'acceptForSession'
                : 'accept'
              : 'decline',
          },
        })
        host.upsert({ ...item, status: answer.allow ? 'allowed' : 'denied' })
        return true
      },
      stop: () => {
        if (threadId && turnId) request('turn/interrupt', { threadId, turnId })
      },
      ended: cancelAll,
    }
  }
}
