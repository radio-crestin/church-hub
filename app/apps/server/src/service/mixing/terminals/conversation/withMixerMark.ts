import type { ConversationItem } from './types'
import { writesMixer } from '../../mcp/mixerWriters'
import { MCP_SERVER_NAME } from '../constants'

const OWN_TOOL = `mcp__${MCP_SERVER_NAME}__`

/**
 * A tool's row marked when it is one of Church Hub's that can write to a
 * mixer: only there does the conversation link to what it changed. Any other
 * item stays as it is.
 */
export function withMixerMark(item: ConversationItem): ConversationItem {
  if (item.kind !== 'tool' || !item.name.startsWith(OWN_TOOL)) return item
  return writesMixer(item.name.slice(OWN_TOOL.length))
    ? { ...item, writesMixer: true }
    : item
}
