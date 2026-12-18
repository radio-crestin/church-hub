import { homedir } from 'node:os'
import { join } from 'node:path'

import type { CliAgentId } from './agentIds'

const envDir = (name: string) => process.env[name] || null

/**
 * Where each agent keeps its user-wide config, MCP servers included: Claude
 * Code's `.claude.json` (in CLAUDE_CONFIG_DIR when set, else the home
 * folder), Codex's `config.toml` (in CODEX_HOME when set, else ~/.codex).
 */
export function agentConfigFile(agent: CliAgentId): string {
  if (agent === 'claude-code') {
    return join(envDir('CLAUDE_CONFIG_DIR') ?? homedir(), '.claude.json')
  }
  return join(envDir('CODEX_HOME') ?? join(homedir(), '.codex'), 'config.toml')
}
