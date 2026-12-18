import { errorBody, json, security } from './mixing-schemas'
import { AGENT_IDS, CLI_AGENTS } from '../../service/mixing/agents/cli/agentIds'
import {
  CLAUDE_CODE_MODES,
  CODEX_MODES,
} from '../../service/mixing/agents/permissions/agentPermissionModes'

const agentStatus = {
  type: 'object',
  properties: {
    id: { type: 'string', enum: AGENT_IDS },
    installed: {
      type: ['boolean', 'null'],
      description:
        "Its program (`claude`, `codex`) is on this computer, found on the server's PATH and the folders its installers use; null for Claude Desktop, an app Church Hub doesn't look for.",
    },
    connected: {
      type: ['boolean', 'null'],
      description:
        "Church Hub's MCP server (`church-hub`) is in the agent's user config: Claude Code's `.claude.json` (in `CLAUDE_CONFIG_DIR` when set, else the home folder), Codex's `config.toml` (in `CODEX_HOME` when set, else `~/.codex`); null for Claude Desktop.",
    },
    active: {
      type: 'boolean',
      description:
        'It changed the mix in the last two minutes (the change log).',
    },
    lastChangeAt: {
      type: ['integer', 'null'],
      description: 'When it last did, within those two minutes (Unix ms).',
    },
  },
  required: ['id', 'installed', 'connected', 'active', 'lastChangeAt'],
}

const modeProperties = {
  claudeCode: {
    type: 'string',
    enum: CLAUDE_CODE_MODES,
    description:
      'Claude Code started by Church Hub: `bypass` (`--dangerously-skip-permissions`), `accept-edits` (`--permission-mode acceptEdits`, the default), `ask` (`--permission-mode default`) or `plan` (`--permission-mode plan`).',
  },
  codex: {
    type: 'string',
    enum: CODEX_MODES,
    description:
      'Codex started by Church Hub: `full-access` (`--ask-for-approval never --sandbox danger-full-access`) or `ask` (`--ask-for-approval on-request --sandbox workspace-write`, the default).',
  },
}

const modesAnswer = json({
  type: 'object',
  properties: {
    data: {
      type: 'object',
      properties: {
        ...modeProperties,
        canChange: {
          type: 'boolean',
          description: 'The caller is an administrator.',
        },
      },
    },
  },
})

const refusedByRole = {
  description: 'Not an administrator (for Connect: or not on this computer)',
  content: errorBody,
}

/** Settings › Mixing › AI agents: each agent's state, its permission mode, and Connect. */
export const mixingAgentSetupPaths = {
  '/api/mixing/agents/status': {
    get: {
      tags: ['Mixing agents'],
      summary: "Each agent's state",
      description:
        'Claude Code, Codex and Claude Desktop: installed, connected (Church Hub in its config) and active (a mixing change in the last two minutes), read when asked. `canConnect`: the caller may use Connect (an administrator, on this computer). Needs `mixing.setup`.',
      security,
      responses: {
        '200': {
          description: 'The agents',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'object',
                properties: {
                  agents: { type: 'array', items: agentStatus },
                  canConnect: { type: 'boolean' },
                },
              },
            },
          }),
        },
      },
    },
  },
  '/api/mixing/agents/permissions': {
    get: {
      tags: ['Mixing agents'],
      summary: "Agents' permission modes",
      description:
        'How much Claude Code and Codex may do without asking when Church Hub starts them in a terminal. Needs `mixing.setup`.',
      security,
      responses: { '200': { description: 'The modes', content: modesAnswer } },
    },
    put: {
      tags: ['Mixing agents'],
      summary: "Change agents' permission modes",
      description:
        'Sets either mode or both; the other stays. Only an administrator (a super admin or the system token), with `mixing.setup`.',
      security,
      requestBody: {
        required: true,
        content: json({ type: 'object', properties: modeProperties }),
      },
      responses: {
        '200': { description: 'The modes now', content: modesAnswer },
        '400': { description: 'Not a mode', content: errorBody },
        '403': refusedByRole,
      },
    },
  },
  '/api/mixing/agents/connect': {
    post: {
      tags: ['Mixing agents'],
      summary: 'Connect an agent',
      description:
        "Registers Church Hub's MCP server with the agent's own command, for the user running Church Hub: `claude mcp add --transport http --scope user church-hub <url> --header …` or `codex mcp add church-hub --env … -- <stdio bridge>`, replacing an earlier registration. Only an administrator, only from this computer (it writes their agent's config), with `mixing.setup`.",
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: { agent: { type: 'string', enum: CLI_AGENTS } },
          required: ['agent'],
        }),
      },
      responses: {
        '200': {
          description: "The agent's state now",
          content: json({ type: 'object', properties: { data: agentStatus } }),
        },
        '400': {
          description: 'Not an agent Church Hub connects',
          content: errorBody,
        },
        '403': refusedByRole,
        '502': {
          description:
            "The agent isn't installed, or its command failed (what it said, without the token)",
          content: errorBody,
        },
      },
    },
  },
}
