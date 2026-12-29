import { type ClaudeMessageLine, claudeItems } from './claudeItems'
import { userContent } from './userContent'
import { OTHERS_CODE_TOOLS } from '../../../agents/permissions/othersCodeTools'
import { MCP_SERVER_NAME } from '../../constants'
import type { AgentProtocol, ConversationHost } from '../AgentProtocol'
import { toolDetail } from '../toolDetail'
import type { AgentQuestion, ConversationAnswer, EndErrorKey } from '../types'

interface ClaudeLine extends ClaudeMessageLine {
  subtype?: string
  session_id?: string
  is_error?: boolean
  result?: string
  errors?: string[]
  duration_ms?: number
  request_id?: string
  request?: {
    subtype?: string
    tool_name?: string
    input?: Record<string, unknown>
    tool_use_id?: string
    permission_suggestions?: unknown[]
    /** The path outside the session's folder that made Claude Code ask. */
    blocked_path?: string
  }
}

interface Pending {
  itemId: string
  input: Record<string, unknown>
  suggestions: unknown[]
  toolUseId: string | undefined
  /** The same command at the same place, which "Allow always" lets go (sameCommand). */
  same: string | null
}

/** Why a turn ended badly, from its result's subtype, when Claude gave no words. */
const END_ERRORS: Record<string, EndErrorKey> = {
  error_max_turns: 'maxTurns',
  error_max_budget_usd: 'maxBudget',
  error_during_execution: 'stopped',
}

interface RuleSuggestion {
  type: 'addRules'
}

/** A tool that takes any package's name: each one is asked for, as a rule would cover them all. */
const isOthersCode = (name: string | undefined) =>
  OTHERS_CODE_TOOLS.some((tool) => name === `mcp__${MCP_SERVER_NAME}__${tool}`)

/**
 * What "Allow always" gives: Claude Code's suggested rules for this very
 * command, kept to this session (it names `localSettings`, a lasting rule in
 * the session folder). Its other suggestions are left out: `setMode` would
 * let every edit and several commands (`touch`, `mv`, `rm`) go unasked, and
 * `addDirectories` would open the whole folder.
 */
const alwaysRules = (suggestions: unknown[]) =>
  suggestions
    .filter(
      (suggestion): suggestion is RuleSuggestion =>
        (suggestion as { type?: unknown } | null)?.type === 'addRules',
    )
    .map((rule) => ({ ...rule, destination: 'session' }))

/**
 * What tells a command that reaches outside the session's folder apart from
 * any other: its words and the path. Claude Code asks for it again whatever
 * its rules say, so Church Hub itself answers the one allowed always.
 */
const sameCommand = ({
  tool_name,
  input,
  blocked_path,
}: NonNullable<ClaudeLine['request']>) =>
  tool_name === 'Bash' && typeof input?.command === 'string' && blocked_path
    ? JSON.stringify([input.command, blocked_path])
    : null

/**
 * Claude Code headless, as the Agent SDK runs it: stream-json both ways and
 * its permission prompts on stdio (`--permission-prompt-tool stdio`), so
 * each reaches the person as Allow and Deny, and AskUserQuestion as its
 * choices. Stop is the SDK's interrupt.
 */
export function claudeProtocol(host: ConversationHost): AgentProtocol {
  const pending = new Map<string, Pending>()
  /** The commands allowed always, in this session (sameCommand). */
  const always = new Set<string>()
  let nextRequest = 1

  const control = (request: unknown) =>
    host.write({
      type: 'control_request',
      request_id: `church-hub-${nextRequest++}`,
      request,
    })

  const respond = (requestId: string, response: unknown) =>
    host.write({
      type: 'control_response',
      response: { subtype: 'success', request_id: requestId, response },
    })

  const cancelAll = () => {
    for (const { itemId } of pending.values()) {
      const item = host.item(itemId)
      if (item?.kind === 'ask' || item?.kind === 'question') {
        host.upsert({ ...item, status: 'cancelled' })
      }
    }
    pending.clear()
  }

  const ask = (
    requestId: string,
    request: NonNullable<ClaudeLine['request']>,
  ) => {
    const input = request.input ?? {}
    const same = sameCommand(request)
    if (same && always.has(same)) {
      respond(requestId, {
        behavior: 'allow',
        updatedInput: input,
        toolUseID: request.tool_use_id,
      })
      return
    }
    const itemId = `ask-${requestId}`
    pending.set(requestId, {
      itemId,
      input,
      suggestions: request.permission_suggestions ?? [],
      toolUseId: request.tool_use_id,
      same,
    })
    if (request.tool_name === 'AskUserQuestion') {
      host.upsert({
        id: itemId,
        kind: 'question',
        requestId,
        questions: (input.questions as AgentQuestion[] | undefined) ?? [],
        answers: null,
        status: 'pending',
      })
      return
    }
    host.upsert({
      id: itemId,
      kind: 'ask',
      requestId,
      name: request.tool_name ?? '',
      // The whole command: what is cut off could be what matters.
      detail:
        typeof input.command === 'string' ? input.command : toolDetail(input),
      canAlways:
        !isOthersCode(request.tool_name) &&
        alwaysRules(request.permission_suggestions ?? []).length > 0,
      status: 'pending',
    })
  }

  return {
    start: () => {},
    onLine: (text) => {
      const line = JSON.parse(text) as ClaudeLine
      switch (line.type) {
        case 'system':
          if (line.subtype === 'init' && line.session_id) {
            host.setAgentSessionId(line.session_id)
          }
          return
        case 'assistant':
        case 'user':
          for (const item of claudeItems(line, host.item, {
            withUser: false,
          })) {
            host.upsert(item)
          }
          return
        case 'result': {
          const ok = line.subtype === 'success' && !line.is_error
          const said = line.errors?.join('\n') || null
          const errorKey =
            ok || said ? undefined : END_ERRORS[line.subtype ?? '']
          host.upsert({
            id: `end-${line.uuid ?? Date.now()}`,
            kind: 'end',
            ok,
            error: ok
              ? null
              : (said ?? (errorKey ? null : (line.result ?? null))),
            ...(errorKey && { errorKey }),
            seconds: Math.round((line.duration_ms ?? 0) / 1000),
          })
          cancelAll()
          host.setBusy(false)
          return
        }
        case 'control_request':
          if (line.request_id && line.request?.subtype === 'can_use_tool') {
            ask(line.request_id, line.request)
          }
          return
        case 'control_cancel_request': {
          const waiting = line.request_id && pending.get(line.request_id)
          if (!waiting || !line.request_id) return
          pending.delete(line.request_id)
          const item = host.item(waiting.itemId)
          if (item?.kind === 'ask' || item?.kind === 'question') {
            host.upsert({ ...item, status: 'cancelled' })
          }
          return
        }
      }
    },
    say: (text, files) => {
      host.write({
        type: 'user',
        session_id: '',
        message: { role: 'user', content: userContent(text, files) },
        parent_tool_use_id: null,
      })
      host.upsert({ id: `say-${Date.now()}`, kind: 'user', text, files })
      host.setBusy(true)
      return true
    },
    answer: (answer: ConversationAnswer) => {
      const waiting = pending.get(answer.requestId)
      const item = waiting && host.item(waiting.itemId)
      if (!waiting || !item) return false
      // Choices answer a question; Allow and Deny a permission prompt.
      if ('answers' in answer) {
        if (item.kind !== 'question') return false
        pending.delete(answer.requestId)
        respond(answer.requestId, {
          behavior: 'allow',
          updatedInput: { ...waiting.input, answers: answer.answers },
          toolUseID: waiting.toolUseId,
        })
        host.upsert({ ...item, answers: answer.answers, status: 'answered' })
        return true
      }
      if (item.kind !== 'ask') return false
      pending.delete(answer.requestId)
      if (answer.allow && answer.always && waiting.same) {
        always.add(waiting.same)
      }
      respond(
        answer.requestId,
        answer.allow
          ? {
              behavior: 'allow',
              updatedInput: waiting.input,
              ...(answer.always && {
                updatedPermissions: alwaysRules(waiting.suggestions),
              }),
              toolUseID: waiting.toolUseId,
            }
          : {
              behavior: 'deny',
              message: 'The person said no.',
              toolUseID: waiting.toolUseId,
            },
      )
      host.upsert({ ...item, status: answer.allow ? 'allowed' : 'denied' })
      return true
    },
    stop: () => control({ subtype: 'interrupt' }),
    // The Agent SDK's applyFlagSettings: it wins over the `--effort` it started with.
    setThinking: (effortLevel) =>
      control({ subtype: 'apply_flag_settings', settings: { effortLevel } }),
    ended: cancelAll,
  }
}
