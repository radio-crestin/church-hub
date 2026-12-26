import type { ConversationItem } from './types'
import type { MixingTool } from '../../mcp/types'
import { MCP_SERVER_NAME } from '../constants'

const OWN_TOOL = `mcp__${MCP_SERVER_NAME}__`

/** Whether an item is one of Church Hub's own tools, as an agent names them. */
export const isOwnTool = (item: ConversationItem) =>
  item.kind === 'tool' && item.name.startsWith(OWN_TOOL)

/**
 * A tool's row marked when it is one of Church Hub's that can write to a
 * mixer: only there does the conversation link to what it changed. Any other
 * item stays as it is.
 */
export function withMixerMark(
  item: ConversationItem,
  tools: readonly MixingTool[],
): ConversationItem {
  if (item.kind !== 'tool' || !isOwnTool(item)) return item
  const name = item.name.slice(OWN_TOOL.length)
  const tool = tools.find((candidate) => candidate.name === name)
  if (!tool || tool.readOnly || tool.review) return item
  return { ...item, writesMixer: true }
}
