import type { TrackedApply } from '../changes/types'

/**
 * Who writes and why: the assistant (`ai`) through MCP, a person
 * (`operator`) through the app; `agent` names the assistant ("Claude Code"). The assistant's writes pass the safety rules.
 */
export type MixWriter = Pick<
  TrackedApply,
  | 'source'
  | 'reason'
  | 'userId'
  | 'gesture'
  | 'agent'
  | 'confirmSoloLoop'
  | 'mixer'
>
