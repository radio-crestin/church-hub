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
  /** A super admin or the system token, by a sign-in nobody can have copied (openSignIn): the only callers that may allow installs. */
  admin: boolean
  /** Its sign-in may have been copied (RequestContext.openSignIn): never `admin`, and told to use a new code (refuseCopiedSignIn). */
  openSignIn?: true
  /** An agent with this computer's agent token (taken only from this computer): it may read files on it. */
  localAgent: boolean
  /**
   * The Church Hub session the agent runs in (its terminal id, known by the
   * session's own token), when it is one running now: its chat gets the
   * playbook steps and the agent's questions.
   */
  sessionId?: string
  /** That session is proposals-only (the person approves each change): it proposes, and every tool that could write to a mixer is refused. */
  review?: boolean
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
  /**
   * Not read-only, but it writes to no mixer (a proposal, a memory row, a
   * question, a capture that leaves the routing alone): a proposals-only
   * session may call it. Every other write is refused there.
   */
  review?: true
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
