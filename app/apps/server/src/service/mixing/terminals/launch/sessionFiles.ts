import { KNOW_HOW_INSTRUCTIONS, KNOW_HOW_PROMPTS } from '../../mcp/knowHow'
import { playbookSkills } from '../../playbooks/skills/playbookSkills'
import type { PlaybookSkill } from '../../playbooks/skills/types'
import {
  CLAUDE_MCP_FILE,
  MCP_SERVER_NAME,
  SESSION_ENV,
  SESSION_HEADER,
  TOKEN_ENV,
} from '../constants'
import type { SessionFile } from '../types'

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
 *   and the session's id from the environment), and the folder is a plugin
 *   whose `commands/` are the 29 know-how commands and whose `skills/` are
 *   the playbooks.
 * - Codex: `AGENTS.md` (the mixing instructions), the commands and the
 *   playbooks as skills in `.codex/skills/`.
 * A shell's session gets the same, so `claude` or `codex` typed in it works.
 */
export function sessionFiles(mcpUrl: string): SessionFile[] {
  const skills = playbookSkills()
  const mcp = {
    mcpServers: {
      [MCP_SERVER_NAME]: {
        type: 'http',
        url: mcpUrl,
        headers: {
          Authorization: `Bearer \${${TOKEN_ENV}}`,
          'X-Church-Hub-Agent': 'Claude Code',
          [SESSION_HEADER]: `\${${SESSION_ENV}}`,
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
    ...skills.map((skill) => ({
      path: `skills/${skill.name}/SKILL.md`,
      content: skillFile(skill),
    })),
    { path: 'AGENTS.md', content: `${KNOW_HOW_INSTRUCTIONS.trim()}\n` },
    ...KNOW_HOW_PROMPTS.map((command) => ({
      path: `.codex/skills/${command.name}/SKILL.md`,
      content: `${frontmatter({
        name: command.name,
        description: command.description,
      })}\n\n${command.body}\n`,
    })),
    ...skills.map((skill) => ({
      path: `.codex/skills/${skill.name}/SKILL.md`,
      content: skillFile(skill),
    })),
  ]
}

const skillFile = (skill: PlaybookSkill) =>
  `${frontmatter({ name: skill.name, description: skill.description })}\n\n${skill.body}\n`
