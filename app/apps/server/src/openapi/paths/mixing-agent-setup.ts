import { errorBody, json, security } from './mixing-schemas'
import { AGENT_IDS, CLI_AGENTS } from '../../service/mixing/agents/cli/agentIds'
import { COMMAND_MODES } from '../../service/mixing/agents/permissions/agentPermissionModes'
import { THINKING_LEVELS } from '../../service/mixing/agents/thinking/thinkingLevels'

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
    enum: COMMAND_MODES,
    description:
      "Claude Code started by Church Hub: `ask` (asks before each command or edit, the default), `free` (never asks) or `off` (runs no command). Church Hub's own tools never ask.",
  },
  codex: {
    type: 'string',
    enum: COMMAND_MODES,
    description: 'Codex started by Church Hub: the same three.',
  },
}

const modesAnswer = json({
  type: 'object',
  properties: {
    data: {
      type: 'object',
      properties: {
        ...modeProperties,
        codexSetsApproval: {
          type: 'boolean',
          description:
            "The person's own Codex config sets `approval_policy`, which wins over Church Hub's: with `ask`, Codex's own terminal then runs no commands (its conversation still asks).",
        },
        canChange: {
          type: 'boolean',
          description: 'The caller is an administrator.',
        },
      },
    },
  },
})

const thinkingProperties = {
  'claude-code': {
    type: 'string',
    enum: THINKING_LEVELS['claude-code'],
    description:
      'How long a new Claude Code thinks before it answers; `high` until changed. One its model lacks becomes the nearest below it.',
  },
  codex: {
    type: 'string',
    enum: THINKING_LEVELS.codex,
    description: 'The same for Codex, which has no `max` here.',
  },
}

const thinkingAnswer = json({
  type: 'object',
  properties: {
    data: {
      type: 'object',
      properties: {
        ...thinkingProperties,
        canChange: {
          type: 'boolean',
          description: 'The caller may change them.',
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
      summary: 'Which agents run commands',
      description:
        'Whether Claude Code and Codex, when Church Hub starts them, run commands on this computer: after asking, freely, or never. Needs `mixing.setup`; `canChange` says whether this caller may change it.',
      security,
      responses: { '200': { description: 'The modes', content: modesAnswer } },
    },
    put: {
      tags: ['Mixing agents'],
      summary: 'Change which agents run commands',
      description:
        'Sets either mode or both; the other stays. Only who may run a terminal here: an administrator (a super admin or the system token) holding `mixing.terminals_run` and `mixing.setup`, from this computer or with other devices allowed (`PUT /api/mixing/terminals/settings`); never an agent.',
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
  '/api/mixing/agents/thinking': {
    get: {
      tags: ['Mixing agents'],
      summary: 'How much a new agent thinks',
      description:
        'The thinking level Claude Code and Codex start with. Needs `mixing.setup`. One already running has its own: `POST /api/mixing/terminals/{id}/thinking`.',
      security,
      responses: {
        '200': { description: 'The levels', content: thinkingAnswer },
      },
    },
    put: {
      tags: ['Mixing agents'],
      summary: 'Change how much a new agent thinks',
      description:
        'Sets either level or both, for the agents started from now on; the other stays. Only who may run a terminal here, with `mixing.setup`; never an agent.',
      security,
      requestBody: {
        required: true,
        content: json({ type: 'object', properties: thinkingProperties }),
      },
      responses: {
        '200': { description: 'The levels now', content: thinkingAnswer },
        '400': {
          description: 'Not a level that agent takes',
          content: errorBody,
        },
        '403': refusedByRole,
      },
    },
  },
  '/api/mixing/agents/session': {
    post: {
      tags: ['Mixing agents'],
      summary: 'Claude Code says which session it is on and how much it thinks',
      description:
        "Called by the hooks Church Hub puts in a session's folder (`UserPromptSubmit`, `Stop`), with the hook's own body: only `session_id` and `effort.level` are read, nothing is kept or logged of the rest. So a restart or the other view goes on after `/clear`, and the menu shows a level picked with `/effort`. Only with the token of a session running in Mixer › Agents, for itself.",
      security,
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          properties: {
            session_id: { type: 'string', format: 'uuid' },
            effort: {
              type: 'object',
              properties: { level: { type: 'string' } },
            },
          },
        }),
      },
      responses: {
        '204': { description: 'Noted; what makes no sense is passed over' },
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
