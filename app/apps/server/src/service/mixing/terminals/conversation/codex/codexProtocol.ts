import { codexItem } from './codexItem'
import {
  CODEX_POLICY,
  type CommandMode,
} from '../../../agents/permissions/agentPermissionModes'
import type { ThinkingLevel } from '../../../agents/thinking/thinkingLevels'
import type { AgentProtocol, ConversationHost } from '../AgentProtocol'
import { toolDetail } from '../toolDetail'
import type { ConversationAnswer, EndErrorKey, NoticeKey } from '../types'

/** The approvals Codex asks for, by method, and what the conversation names them. */
const APPROVALS: Record<string, string> = {
  'item/commandExecution/requestApproval': 'Shell',
  'item/fileChange/requestApproval': 'Edit',
  'item/permissions/requestApproval': 'Permissions',
}

/** Codex asks before an MCP tool as if the tool's server asked the person something. */
const ELICITATION = 'mcpServer/elicitation/request'

/** The MCP tool Codex asks about, as an agent names it, with what it is called with; null for any other question. */
function toolAsked(line: RpcLine): { name: string; detail: string } | null {
  if (line.method !== ELICITATION) return null
  const { serverName, message, _meta } = (line.params ?? {}) as {
    serverName?: string
    message?: string
    _meta?: { codex_approval_kind?: string; tool_params?: unknown } | null
  }
  if (_meta?.codex_approval_kind !== 'mcp_tool_call') return null
  const tool = /tool "([^"]+)"/.exec(message ?? '')?.[1]
  return {
    name: tool ? `mcp__${serverName}__${tool}` : String(serverName),
    detail: toolDetail(_meta.tool_params) || String(message ?? ''),
  }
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
  mode: CommandMode
  /** The thread to continue; null starts one. */
  threadId: string | null
  /** How long it thinks: it goes with each turn. */
  thinking: ThinkingLevel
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
    /** Null until Codex has the thread, new or resumed: what is said before waits for it. */
    let threadId: string | null = null
    let effort = options.thinking
    let turnId: string | null = null
    /** When the turn now running was sent, for its "Done in N seconds". */
    let turnStartedAt = 0
    const replies = new Map<number, (line: RpcLine) => void>()
    const approvals = new Map<
      string,
      { rpcId: number | string; itemId: string; isTool: boolean }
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

    /** Codex's own words when it gave some, else Church Hub's line by its key. */
    const notice = (text: string | undefined, key: NoticeKey) =>
      host.upsert({
        id: `notice-${Date.now()}`,
        kind: 'notice',
        ...(text ? { text } : { text: '', key }),
      })

    /** turn/start was sent and its reply (the turn's id) hasn't come yet. */
    let starting = false
    /** Stop came before that reply: the turn is interrupted once it has an id. */
    let stopWhenStarted = false

    /** The thread couldn't start (not logged in, …): each message after it ends at once, its reason shown once as a notice. */
    let threadFailed = false

    /** The turn is over, as Codex reported it or because it never began. */
    const endTurn = (
      id: string,
      ok: boolean,
      error: string | null,
      errorKey?: EndErrorKey,
    ) => {
      host.upsert({
        id: `end-${id}`,
        kind: 'end',
        ok,
        error,
        ...(errorKey && { errorKey }),
        seconds: turnStartedAt
          ? Math.round((Date.now() - turnStartedAt) / 1000)
          : 0,
      })
      turnId = null
      cancelAll()
      host.setBusy(false)
    }

    const startTurn = (input: unknown[]) => {
      turnStartedAt = Date.now()
      if (threadFailed) {
        endTurn(String(Date.now()), false, null, 'notStarted')
        return
      }
      if (!threadId) {
        queued.push(input)
        return
      }
      starting = true
      request('turn/start', { threadId, input, effort }, (line) => {
        starting = false
        const turn = line.result?.turn as { id?: string } | undefined
        turnId = turn?.id ?? null
        if (turnId && stopWhenStarted) {
          request('turn/interrupt', { threadId, turnId })
        }
        stopWhenStarted = false
        if (line.error) {
          notice(line.error.message, 'codexRefused')
          endTurn(String(Date.now()), false, null, 'notStarted')
        }
      })
    }

    const onThread = (line: RpcLine) => {
      const thread = line.result?.thread as { id?: string } | undefined
      if (line.error || !thread?.id) {
        threadFailed = true
        notice(line.error?.message, 'codexNoThread')
        // What was waiting for the thread ends now, so busy clears.
        if (queued.splice(0).length > 0) {
          endTurn(String(Date.now()), false, null, 'notStarted')
        }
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
      const tool = toolAsked(line)
      const name = tool?.name ?? (line.method && APPROVALS[line.method])
      if (!name) {
        // Nothing here can answer it (a server's own question, a form): say so at once.
        host.write({
          id: line.id,
          error: { code: -32601, message: 'Church Hub does not answer this' },
        })
        return
      }
      const params = line.params ?? {}
      const requestId = String(line.id)
      const itemId = `ask-${requestId}`
      approvals.set(requestId, {
        rpcId: line.id,
        itemId,
        isTool: tool !== null,
      })
      host.upsert({
        id: itemId,
        kind: 'ask',
        requestId,
        name,
        detail: tool?.detail ?? String(params.command ?? params.reason ?? ''),
        // Always would cover the tool, whatever it is called with next.
        canAlways: tool === null,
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
        case 'item/agentMessage/delta':
          host.append(String(params.itemId ?? ''), String(params.delta ?? ''))
          return
        case 'turn/completed': {
          const turn = (params.turn ?? {}) as {
            id?: string
            status?: string
            error?: { message?: string } | null
          }
          const ok = turn.status === 'completed'
          const said = ok ? null : (turn.error?.message ?? null)
          endTurn(
            turn.id ?? String(Date.now()),
            ok,
            said,
            ok || said ? undefined : 'stopped',
          )
          return
        }
        case 'error': {
          const error = params.error as { message?: string } | undefined
          notice(
            error?.message ??
              (typeof params.message === 'string' ? params.message : undefined),
            'codexFailed',
          )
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
            // Resumed or new, the thread runs in today's permission mode.
            const policy = { cwd: options.cwd, ...CODEX_POLICY[options.mode] }
            if (options.threadId) {
              request(
                'thread/resume',
                { threadId: options.threadId, ...policy },
                onThread,
              )
            } else request('thread/start', policy, onThread)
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
        // The message and busy first: a turn that can't start ends at once,
        // after it.
        host.upsert({ id: `say-${Date.now()}`, kind: 'user', text, files })
        host.setBusy(true)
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
          result: waiting.isTool
            ? {
                action: answer.allow ? 'accept' : 'decline',
                content: answer.allow ? {} : null,
                _meta: null,
              }
            : {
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
        if (threadId && turnId) {
          request('turn/interrupt', { threadId, turnId })
          return
        }
        if (starting) {
          stopWhenStarted = true
          return
        }
        // Still waiting for its thread: nothing ran yet, so it ends here.
        queued.splice(0)
        endTurn(String(Date.now()), false, null, 'stopped')
      },
      setThinking: (level) => {
        effort = level
      },
      ended: cancelAll,
    }
  }
}
