import { join } from 'node:path'

import { defaultShell } from './defaultShell'
import { terminalEnv } from './terminalEnv'
import { AGENT_PROGRAMS } from '../../agents/cli/agentIds'
import { checkBatchArgs } from '../../agents/cli/checkBatchArgs'
import { findAgentProgram } from '../../agents/cli/findAgentProgram'
import { agentPermissionArgs } from '../../agents/permissions/agentPermissionArgs'
import type {
  AgentPermissionModes,
  CommandMode,
} from '../../agents/permissions/agentPermissionModes'
import { codexSetsApproval } from '../../agents/permissions/codexSetsApproval'
import { OTHERS_CODE_TOOLS } from '../../agents/permissions/othersCodeTools'
import type { ThinkingLevel } from '../../agents/thinking/thinkingLevels'
import {
  CLAUDE_ASK_FILE,
  CLAUDE_MCP_FILE,
  MCP_SERVER_NAME,
  SESSION_ENV,
  TOKEN_ENV,
  TOOL_TIMEOUT_SEC,
} from '../constants'
import type { SessionMode } from '../conversation/types'
import type { LaunchPlan, TerminalAgent } from '../types'

export interface LaunchContext {
  agent: TerminalAgent
  /** Settings › Mixing › AI agents: whether each agent runs commands, and asks first. */
  modes: AgentPermissionModes
  terminalId: string
  label: string
  sessionDir: string
  mcpUrl: string
  token: string
  /** Headless, shown as a conversation, or in its own terminal. */
  mode: SessionMode
  /** The agent's own session: Claude Code's id (always set), Codex's thread (once it has one). */
  agentSessionId: string | null
  /** That session has something to resume, not only an id. */
  resumable: boolean
  /** How long the agent thinks; null for a shell. */
  thinking: ThinkingLevel | null
  /** Proposals-only: Claude Code and Codex get only the session's own MCP server, never one registered with the shared agent token. */
  review: boolean
}

/** Claude Code headless, as the Agent SDK runs it: stream-json both ways, permission prompts on stdio. */
const CLAUDE_HEADLESS = [
  '--output-format',
  'stream-json',
  '--verbose',
  '--input-format',
  'stream-json',
  '--permission-prompt-tool',
  'stdio',
]

/** Claude Code's session: the same id whichever way it is shown, resumed once it has a transcript. */
function claudeSessionArgs(ctx: LaunchContext): string[] {
  if (!ctx.agentSessionId) return []
  return [ctx.resumable ? '--resume' : '--session-id', ctx.agentSessionId]
}

/**
 * Codex's arguments: the app server for a conversation (its mode goes with
 * the thread too, codexProtocol: a resumed one keeps its old one), else its terminal,
 * resuming the conversation's thread when there is one.
 */
function codexArgs(ctx: LaunchContext): string[] {
  if (ctx.mode === 'conversation') {
    return [
      ...agentPermissionArgs('codex', ctx.modes),
      ...codexConfig(ctx, true),
      'app-server',
    ]
  }
  // Its own terminal asks before every command in a folder it doesn't trust,
  // but where the person's config says when to ask: there it runs none.
  const untrusted = ctx.modes.codex === 'ask' && !codexSetsApproval()
  const modes: AgentPermissionModes =
    ctx.modes.codex === 'ask' && !untrusted
      ? { ...ctx.modes, codex: 'off' }
      : ctx.modes
  const resume =
    ctx.resumable && ctx.agentSessionId ? ['resume', ctx.agentSessionId] : []
  return [
    ...resume,
    ...agentPermissionArgs('codex', modes, untrusted),
    ...codexConfig({ ...ctx, modes }, !untrusted),
    ...(ctx.thinking
      ? ['-c', `model_reasoning_effort=${toml(ctx.thinking)}`]
      : []),
  ]
}

/**
 * A TOML string: a literal one ('…') unless it holds a quote or a line
 * break, so a `.cmd` Codex on Windows gets no `"`, which cmd.exe can't take
 * (checkBatchArgs). A Windows path stays as it is: no escapes in a literal.
 */
const toml = (text: string) =>
  /['\r\n]/.test(text) ? JSON.stringify(text) : `'${text}'`

/** What Codex does with the tools that put someone else's code here, by the setting for commands. */
const OTHERS_CODE: Record<CommandMode, string[]> = {
  ask: [
    `tools={ ${OTHERS_CODE_TOOLS.map((tool) => `${tool} = { approval_mode = 'prompt' }`).join(', ')} }`,
  ],
  free: [],
  off: [
    `disabled_tools=[${OTHERS_CODE_TOOLS.map((tool) => toml(tool)).join(', ')}]`,
  ],
}

/** Church Hub over HTTP, the session's token from the environment: one MCP server's TOML keys. */
function codexServer(ctx: LaunchContext): string[] {
  return [
    `url=${toml(ctx.mcpUrl)}`,
    `bearer_token_env_var=${toml(TOKEN_ENV)}`,
    "http_headers={ X-Church-Hub-Agent = 'Codex' }",
    `tool_timeout_sec=${TOOL_TIMEOUT_SEC}`,
    // Church Hub's own tools don't ask, whatever the mode (Codex would ask for each that writes), but for those that count as a command.
    "default_tools_approval_mode='approve'",
    ...OTHERS_CODE[ctx.modes.codex],
  ]
}

/**
 * Codex's MCP config, as `-c` overrides. A proposals-only session sets the whole
 * `mcp_servers` table, which replaces the person's own (Codex's
 * `--strict-mcp-config`): a Church Hub registered there with the shared
 * agent token would let the review write to a mixer. The folder is trusted, or
 * not where Codex should ask for every command: it does that by itself there.
 */
function codexConfig(ctx: LaunchContext, trusted: boolean): string[] {
  const servers = ctx.review
    ? [
        `mcp_servers={ ${MCP_SERVER_NAME} = { ${codexServer(ctx).join(', ')} } }`,
      ]
    : codexServer(ctx).map((entry) => `mcp_servers.${MCP_SERVER_NAME}.${entry}`)
  return [
    ...servers,
    `projects={ ${toml(ctx.sessionDir)} = { trust_level = '${trusted ? 'trusted' : 'untrusted'}' } }`,
  ].flatMap((value) => ['-c', value])
}

/**
 * The program, arguments and environment of a new terminal (AI Mixing's
 * buildLaunchPlan): Claude Code with the session's MCP config and know-how
 * plugin, Codex with its MCP config as overrides, or this computer's shell.
 * Every one gets its session's own token (its MCP identity) and Church
 * Hub's address in its environment. An agent shown as a conversation runs headless (Claude
 * Code's stream-json, Codex's app server). Throws when the agent's CLI
 * isn't installed.
 */
export function launchPlan(ctx: LaunchContext): LaunchPlan {
  const env = terminalEnv({
    [TOKEN_ENV]: ctx.token,
    CHURCH_HUB_URL: ctx.mcpUrl,
    [SESSION_ENV]: ctx.terminalId,
    CHURCH_HUB_TERMINAL_LABEL: ctx.label,
    CHURCH_HUB_SESSION_DIR: ctx.sessionDir,
  })
  if (ctx.agent === 'shell') {
    const shell = defaultShell()
    return { command: shell.program, args: shell.args, env }
  }
  const command = findAgentProgram(ctx.agent)
  if (!command) {
    throw new Error(
      `${AGENT_PROGRAMS[ctx.agent]} is not installed on this computer`,
    )
  }
  // Its permission mode's flags come right after the program's name (after
  // `resume <thread>` for Codex).
  const args =
    ctx.agent === 'claude-code'
      ? [
          ...agentPermissionArgs(ctx.agent, ctx.modes),
          ...(ctx.modes.claudeCode === 'ask'
            ? ['--settings', join(ctx.sessionDir, CLAUDE_ASK_FILE)]
            : []),
          '--mcp-config',
          join(ctx.sessionDir, CLAUDE_MCP_FILE),
          ...(ctx.review ? ['--strict-mcp-config'] : []),
          '--plugin-dir',
          ctx.sessionDir,
          '--allowedTools',
          `mcp__${MCP_SERVER_NAME}`,
          ...(ctx.thinking ? ['--effort', ctx.thinking] : []),
          ...claudeSessionArgs(ctx),
          ...(ctx.mode === 'conversation' ? CLAUDE_HEADLESS : []),
        ]
      : codexArgs(ctx)
  checkBatchArgs(command, args)
  return {
    command,
    args,
    env:
      ctx.agent === 'claude-code'
        ? {
            ...env,
            MCP_TOOL_TIMEOUT: String(TOOL_TIMEOUT_SEC * 1000),
            ...(process.platform === 'win32' && {
              CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN: '1',
            }),
          }
        : env,
  }
}
