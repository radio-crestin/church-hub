import type { z } from 'zod'

import type { Permission } from '../../users'

/**
 * Who calls a mixing tool: an agent over MCP, named by its client ("Claude
 * Code", "Codex"), or a person in the app through the tool's REST twin.
 */
export interface ToolCaller {
  kind: 'agent' | 'user'
  /** The agent's display name; null for a person. */
  agent: string | null
  /** The signed-in person (or the paired device's person) behind the call. */
  userId: number | null
  /** The permissions the call holds: a tool checks them for what only some inputs do. */
  permissions: readonly Permission[]
  /** A super admin or the system token: the only callers that may allow installs. */
  admin: boolean
  /** Called with the Mixing agent token, which only works from this computer (an agent the app set up here). */
  localAgent: boolean
  /** Aborts when the caller gives up: the REST request closes, or the agent cancels the MCP call. */
  signal?: AbortSignal
}

/**
 * One mixing tool: the one function both MCP and REST call, with its input
 * schema (validated before `run`) and the permission it needs.
 */
export interface MixingTool<I extends z.ZodType = z.ZodType, O = unknown> {
  /** AI Mixing's name, kept for agents: `list_playbooks`, `osc_set_parameter`. */
  name: string
  description: string
  input: I
  permission: Permission
  /** Reads only: MCP's readOnlyHint. */
  readOnly?: boolean
  run(input: z.infer<I>, caller: ToolCaller): O | Promise<O>
}

/** An image result (a spectrogram, a room picture): MCP image content, the bytes over REST. */
export class ToolImage {
  constructor(
    readonly bytes: Uint8Array,
    readonly text: string,
    readonly mimeType: 'image/png' | 'image/jpeg' = 'image/png',
  ) {}
}
