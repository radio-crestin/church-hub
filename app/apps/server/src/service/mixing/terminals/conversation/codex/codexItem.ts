import { TOOL_OUTPUT_MAX } from '../../constants'
import { toolDetail, toolOutput } from '../toolDetail'
import type { ConversationItem } from '../types'

interface CodexThreadItem {
  id?: string
  type?: string
  text?: string
  summary?: string[]
  content?: string[]
  command?: string | string[]
  aggregatedOutput?: string | null
  status?: string
  changes?: { path?: string }[]
  server?: string
  tool?: string
  arguments?: unknown
  result?: { content?: unknown } | null
  error?: { message?: string } | null
  query?: string
}

/** A tool item's state from Codex's status (`inProgress`, `completed`, `failed`, `declined`). */
function toolStatus(item: CodexThreadItem, completed: boolean) {
  if (item.status === 'failed' || item.status === 'declined' || item.error) {
    return 'failed' as const
  }
  return completed || item.status === 'completed'
    ? ('done' as const)
    : ('running' as const)
}

/**
 * A Codex app-server thread item as a conversation item: its message,
 * reasoning, or a tool (a command, a file change, an MCP call, a web
 * search); null for what the conversation already shows (the person's own
 * message) or doesn't (anything else).
 */
export function codexItem(
  raw: unknown,
  completed: boolean,
): ConversationItem | null {
  const item = (raw ?? {}) as CodexThreadItem
  if (!item.id) return null
  const tool = (name: string, detail: string, output: string | null) => ({
    id: item.id as string,
    kind: 'tool' as const,
    name,
    detail,
    output:
      output === null || !completed
        ? null
        : toolOutput(output, TOOL_OUTPUT_MAX),
    status: toolStatus(item, completed),
  })
  switch (item.type) {
    case 'agentMessage':
      return item.text?.trim()
        ? { id: item.id, kind: 'text', text: item.text }
        : null
    case 'reasoning': {
      const text = [...(item.summary ?? []), ...(item.content ?? [])].join('\n')
      return text.trim() ? { id: item.id, kind: 'thinking', text } : null
    }
    case 'commandExecution':
      return tool(
        'Shell',
        Array.isArray(item.command)
          ? item.command.join(' ')
          : String(item.command ?? ''),
        item.aggregatedOutput ?? '',
      )
    case 'fileChange':
      return tool(
        'Edit',
        (item.changes ?? [])
          .map((change) => change.path)
          .filter(Boolean)
          .join(', '),
        null,
      )
    case 'mcpToolCall':
      return tool(
        `mcp__${item.server ?? ''}__${item.tool ?? ''}`,
        toolDetail(item.arguments),
        item.error?.message ??
          toolOutput(item.result?.content, TOOL_OUTPUT_MAX),
      )
    case 'webSearch':
      return tool('WebSearch', item.query ?? '', null)
    default:
      return null
  }
}
