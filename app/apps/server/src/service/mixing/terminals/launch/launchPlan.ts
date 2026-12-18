import { join } from 'node:path'

import { checkBatchArgs } from './checkBatchArgs'
import { defaultShell } from './defaultShell'
import { terminalEnv } from './terminalEnv'
import { AGENT_PROGRAMS } from '../../agents/cli/agentIds'
import { findAgentProgram } from '../../agents/cli/findAgentProgram'
import { agentPermissionArgs } from '../../agents/permissions/agentPermissionArgs'
import type { AgentPermissionModes } from '../../agents/permissions/agentPermissionModes'
import {
  CLAUDE_MCP_FILE,
  MCP_SERVER_NAME,
  TOKEN_ENV,
  TOOL_TIMEOUT_SEC,
} from '../constants'
import type { LaunchPlan, TerminalAgent } from '../types'

export interface LaunchContext {
  agent: TerminalAgent
  /** Settings › Mixing › AI agents: how much each agent may do without asking. */
  modes: AgentPermissionModes
  terminalId: string
  label: string
  sessionDir: string
  cwd: string
  mcpUrl: string
  token: string
}

const toml = (text: string) => JSON.stringify(text)

/** Codex's MCP config, as `-c` overrides: Church Hub over HTTP, the token from the environment. */
function codexConfig(ctx: LaunchContext): string[] {
  const server = `mcp_servers.${MCP_SERVER_NAME}`
  return [
    `${server}.url=${toml(ctx.mcpUrl)}`,
    `${server}.bearer_token_env_var=${toml(TOKEN_ENV)}`,
    `${server}.http_headers={ "X-Church-Hub-Agent" = "Codex" }`,
    `${server}.tool_timeout_sec=${TOOL_TIMEOUT_SEC}`,
    ...(ctx.cwd === ctx.sessionDir
      ? [`projects={ ${toml(ctx.cwd)} = { trust_level = "trusted" } }`]
      : []),
  ].flatMap((value) => ['-c', value])
}

/**
 * The program, arguments and environment of a new terminal (AI Mixing's
 * buildLaunchPlan): Claude Code with the session's MCP config and know-how
 * plugin, Codex with its MCP config as overrides, or this computer's shell.
 * Every one gets the agent token and Church Hub's address in its
 * environment. Throws when the agent's CLI isn't installed.
 */
export function launchPlan(ctx: LaunchContext): LaunchPlan {
  const env = terminalEnv({
    [TOKEN_ENV]: ctx.token,
    CHURCH_HUB_URL: ctx.mcpUrl,
    CHURCH_HUB_TERMINAL_ID: ctx.terminalId,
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
  // Its permission mode's flags come right after the program's name.
  const modeArgs = agentPermissionArgs(ctx.agent, ctx.modes)
  const args =
    ctx.agent === 'claude-code'
      ? [
          ...modeArgs,
          '--mcp-config',
          join(ctx.sessionDir, CLAUDE_MCP_FILE),
          '--plugin-dir',
          ctx.sessionDir,
          '--allowedTools',
          `mcp__${MCP_SERVER_NAME}`,
        ]
      : [...modeArgs, ...codexConfig(ctx)]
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
