import { KNOW_HOW_INSTRUCTIONS, KNOW_HOW_PROMPTS } from '../../mcp/knowHow'
import { MCP_SERVER_NAME } from '../constants'
import type { SessionFile } from '../types'

/** The agent token reaches agents only through their environment, never a file. */
export const TOKEN_ENV = 'CHURCH_HUB_AGENT_TOKEN'

/** The Claude Code MCP config's file in a session folder (`--mcp-config`). */
export const CLAUDE_MCP_FILE = 'church-hub.mcp.json'

const frontmatter = (fields: Record<string, string | null>) =>
  [
    '---',
    ...Object.entries(fields)
      .filter(([, value]) => value !== null)
      .map(([key, value]) => `${key}: ${JSON.stringify(value)}`),
    '---',
  ].join('\n')

/**
 * What every session folder holds, for whichever agent runs in it (AI
 * Mixing's buildLaunchPlan files, plus Claude Code's):
 * - Claude Code: `church-hub.mcp.json` (Church Hub's MCP over HTTP, the token
 *   from the environment), and the folder is a plugin whose `commands/` are
 *   the 29 know-how commands.
 * - Codex: `AGENTS.md` (the mixing instructions) and the commands as skills
 *   in `.codex/skills/`.
 * A shell's session gets the same, so `claude` or `codex` typed in it works.
 */
export function sessionFiles(mcpUrl: string): SessionFile[] {
  const mcp = {
    mcpServers: {
      [MCP_SERVER_NAME]: {
        type: 'http',
        url: mcpUrl,
        headers: {
          Authorization: `Bearer \${${TOKEN_ENV}}`,
          'X-Church-Hub-Agent': 'Claude Code',
        },
      },
    },
  }
  const plugin = {
    name: MCP_SERVER_NAME,
    description: "Church Hub's mixing know-how: one command per job",
    version: '1.0.0',
  }
  return [
    { path: CLAUDE_MCP_FILE, content: `${JSON.stringify(mcp, null, 2)}\n` },
    {
      path: '.claude-plugin/plugin.json',
      content: `${JSON.stringify(plugin, null, 2)}\n`,
    },
    ...KNOW_HOW_PROMPTS.map((command) => ({
      path: `commands/${command.name}.md`,
      content: `${frontmatter({
        description: command.description,
        'argument-hint': command.argumentHint,
      })}\n\n${command.body}\n`,
    })),
    { path: 'AGENTS.md', content: `${KNOW_HOW_INSTRUCTIONS.trim()}\n` },
    ...KNOW_HOW_PROMPTS.map((command) => ({
      path: `.codex/skills/${command.name}/SKILL.md`,
      content: `${frontmatter({
        name: command.name,
        description: command.description,
      })}\n\n${command.body}\n`,
    })),
  ]
}
