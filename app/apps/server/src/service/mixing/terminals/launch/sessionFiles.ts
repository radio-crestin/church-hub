import { OTHERS_CODE_TOOLS } from '../../agents/permissions/othersCodeTools'
import { KNOW_HOW_PROMPTS, knowHowInstructions } from '../../mcp/knowHow'
import { playbookSkills } from '../../playbooks/skills/playbookSkills'
import type { PlaybookSkill } from '../../playbooks/skills/types'
import {
  CLAUDE_ASK_FILE,
  CLAUDE_MCP_FILE,
  MCP_SERVER_NAME,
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
 * - Claude Code: `church-hub.mcp.json` (Church Hub's MCP over HTTP, with the
 *   session's own token from the environment: it says which session calls), `church-hub.ask.json`
 *   (which of its tools ask, where the person is asked first), and the folder is a plugin
 *   whose `commands/` are the 30 know-how commands, whose `skills/` are
 *   the playbooks, and whose `hooks/` tell Church Hub with each message
 *   which session it is on and how much it thinks (noteAgentState).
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
        },
      },
    },
  }
  const ask = {
    permissions: {
      ask: OTHERS_CODE_TOOLS.map((tool) => `mcp__${MCP_SERVER_NAME}__${tool}`),
    },
  }
  const tell = [
    {
      hooks: [
        {
          type: 'http',
          url: new URL('/api/mixing/agents/session', mcpUrl).href,
          headers: { Authorization: `Bearer $${TOKEN_ENV}` },
          allowedEnvVars: [TOKEN_ENV],
          timeout: 5,
        },
      ],
    },
  ]
  const hooks = { hooks: { UserPromptSubmit: tell, Stop: tell } }
  const plugin = {
    name: MCP_SERVER_NAME,
    description: "Church Hub's mixing know-how: one command per job",
    version: '1.0.0',
  }
  return [
    { path: CLAUDE_MCP_FILE, content: `${JSON.stringify(mcp, null, 2)}\n` },
    { path: CLAUDE_ASK_FILE, content: `${JSON.stringify(ask, null, 2)}\n` },
    {
      path: '.claude-plugin/plugin.json',
      content: `${JSON.stringify(plugin, null, 2)}\n`,
    },
    {
      path: 'hooks/hooks.json',
      content: `${JSON.stringify(hooks, null, 2)}\n`,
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
    { path: 'AGENTS.md', content: `${knowHowInstructions().trim()}\n` },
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
