import { TOOL_OUTPUT_MAX } from '../../constants'
import { toolDetail, toolOutput } from '../toolDetail'
import type { ConversationItem } from '../types'

/** A line of Claude Code's stream-json, or of its transcript: the parts read here. */
export interface ClaudeMessageLine {
  type?: string
  uuid?: string
  parent_tool_use_id?: string | null
  isMeta?: boolean
  isSynthetic?: boolean
  message?: { id?: string; content?: unknown }
}

interface Block {
  type?: string
  text?: string
  thinking?: string
  id?: string
  name?: string
  input?: unknown
  tool_use_id?: string
  content?: unknown
  is_error?: boolean
}

/** What Claude Code writes as if the person had: slash commands, reminders, their output. */
const NOT_SAID = /^<(command-|local-command-|system-reminder|user-memory)/

const blocks = (content: unknown): Block[] =>
  typeof content === 'string'
    ? [{ type: 'text', text: content }]
    : Array.isArray(content)
      ? (content as Block[])
      : []

/**
 * The conversation items one message line adds or changes: the agent's
 * words, thinking and tool calls; a tool's result (finishing its item,
 * found through `known`); and, from a transcript, what the person wrote.
 * A subagent's own steps stay inside its tool call.
 */
export function claudeItems(
  line: ClaudeMessageLine,
  known: (id: string) => ConversationItem | undefined,
  { withUser }: { withUser: boolean },
): ConversationItem[] {
  if (line.parent_tool_use_id || !line.message) return []
  const key = line.uuid ?? line.message.id ?? String(Date.now())
  const items: ConversationItem[] = []
  blocks(line.message.content).forEach((block, i) => {
    const id = `${key}:${i}`
    if (line.type === 'assistant') {
      if (block.type === 'text' && block.text?.trim()) {
        items.push({ id, kind: 'text', text: block.text })
      } else if (block.type === 'thinking' && block.thinking?.trim()) {
        items.push({ id, kind: 'thinking', text: block.thinking })
      } else if (block.type === 'tool_use' && block.id && block.name) {
        items.push({
          id: block.id,
          kind: 'tool',
          name: block.name,
          detail: toolDetail(block.input),
          output: null,
          status: 'running',
        })
      }
      return
    }
    if (line.type !== 'user') return
    if (block.type === 'tool_result' && block.tool_use_id) {
      const tool = known(block.tool_use_id)
      if (tool?.kind !== 'tool') return
      items.push({
        ...tool,
        output: toolOutput(block.content, TOOL_OUTPUT_MAX),
        status: block.is_error ? 'failed' : 'done',
      })
    } else if (
      withUser &&
      block.type === 'text' &&
      block.text?.trim() &&
      !line.isMeta &&
      !line.isSynthetic &&
      !NOT_SAID.test(block.text.trim())
    ) {
      items.push({ id, kind: 'user', text: block.text, files: [] })
    }
  })
  return items
}
