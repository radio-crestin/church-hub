import { z } from 'zod'

import { errorBody, json, security } from './mixing-schemas'
import { loadMixingTools } from '../../service/mixing/mcp/loadMixingTools'
import type { MixingTool } from '../../service/mixing/mcp/types'
import { takeTurns } from '../../utils/takeTurns'

const connection = {
  type: 'object',
  properties: {
    url: {
      type: 'string',
      example: 'http://127.0.0.1:3000/api/mixing/mcp',
      description: 'The MCP endpoint (streamable HTTP).',
    },
    token: {
      type: 'string',
      description:
        'The agent token: `Authorization: Bearer <token>`, accepted only from this computer, for Mixing only.',
    },
    stdio: {
      type: 'object',
      description:
        "The stdio bridge for agents that start a command (Claude Desktop, Codex): Church Hub's own server with `--mcp`, forwarding to the endpoint.",
      properties: {
        command: { type: 'string' },
        args: { type: 'array', items: { type: 'string' } },
        env: { type: 'object', additionalProperties: { type: 'string' } },
        temporary: {
          type: 'boolean',
          description:
            "True when the command's path changes at every start (a Linux AppImage mounts itself elsewhere each time): the agent's config needs it again after a restart.",
        },
      },
    },
  },
}

const errors = {
  '400': { description: 'Not a valid input for the tool', content: errorBody },
  '403': {
    description:
      "The tool's permission is missing, or the input asks for more: an administrator's, or `mixing.setup` to write the console's setup (routing, +48V, its own settings and preferences), to undo such a change or to restore with `withSetup`",
    content: errorBody,
  },
  '404': {
    description: 'No such tool, or nothing by the id it was given',
    content: errorBody,
  },
  '409': {
    description:
      'No console connected, a change that conflicts with the current state, or the audio process refused it (then `source` is `audio` and `error` says why, in plain words). ' +
      "A refusal the app says in the person's language carries `data.text` (`busy.recording` / `busy.playback` with `name`: a recording or playback runs).",
    content: errorBody,
  },
  '413': {
    description: 'A file over its limit (a scene file: 1 MB)',
    content: errorBody,
  },
  '503': {
    description: 'The audio process is missing, stopped or did not answer',
    content: errorBody,
  },
}

/** The tools that can answer a picture (a ToolImage) over REST, and its type. */
const IMAGE_TOOLS: Record<string, 'image/png' | 'image/jpeg'> = {
  osc_generate_spectrogram_png: 'image/png',
  recording_spectrogram: 'image/png',
  room_predict_acoustics: 'image/png',
  room_render_geometry: 'image/png',
  room_screenshot: 'image/png',
  room_read_image: 'image/jpeg',
}

/** One tool's REST twin, documented from its own input schema. */
const toolPath = (tool: MixingTool): [path: string, operations: object] => [
  `/api/mixing/tools/${tool.name}`,
  {
    post: {
      tags: ['Mixing agents'],
      summary: tool.name,
      description: `${tool.description}\n\nThe same function as the MCP tool \`${tool.name}\`. Needs \`${tool.permission}\`.${tool.readOnly || tool.review ? '' : ' Refused (403) to a proposals-only session.'}`,
      security,
      requestBody: {
        required: false,
        content: json(z.toJSONSchema(tool.input, { io: 'input' })),
      },
      responses: {
        '200': {
          description:
            'The result (`{ data }`); a tool that draws or reads a picture answers the image itself.',
          content: {
            'application/json': {
              schema: { type: 'object', properties: { data: {} } },
            },
            ...(tool.name in IMAGE_TOOLS && {
              [IMAGE_TOOLS[tool.name] as string]: {
                schema: { type: 'string', format: 'binary' },
              },
            }),
          },
        },
        ...errors,
      },
    },
  },
]

export const mixingAgentsPaths = {
  '/api/mixing/mcp': {
    post: {
      tags: ['Mixing agents'],
      summary: 'MCP for AI agents (streamable HTTP)',
      description:
        "The Model Context Protocol endpoint for AI agents (Claude Code, Claude Desktop, Codex, any MCP client): every tool below, the 30 commands of mixing know-how as prompts, and the know-how as the server's instructions. Stateless: each request is answered on its own (no session). Every write goes through the same change log and safety rules as the app, logged as source `ai` with the agent's name (from the `X-Church-Hub-Agent` header or the client's User-Agent). Authenticate with the agent token from this computer (`Authorization: Bearer`), a Church Hub session's own token (which says which session calls), or as a signed-in or paired client; tools are listed by the caller's permissions. A proposals-only session's tools (the person approves each change) are only those that read or write to no mixer: it proposes (proposal_save), and every other tool is refused. Needs `mixing.view`.",
      security,
      requestBody: {
        required: true,
        content: json({ type: 'object', description: 'A JSON-RPC message.' }),
      },
      responses: {
        '200': {
          description: 'The JSON-RPC answer, as JSON or an SSE stream.',
        },
        '202': { description: 'A notification, accepted.' },
        '401': { description: 'Not signed in', content: errorBody },
      },
    },
  },
  '/api/mixing/tools': {
    get: {
      tags: ['Mixing agents'],
      summary: 'The mixing tools',
      description:
        'Every tool the caller may use: its name, description, permission and input schema (JSON Schema). Each has a REST twin at `POST /api/mixing/tools/{name}`. Needs `mixing.view`.',
      security,
      responses: {
        '200': {
          description: 'The tools',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    description: { type: 'string' },
                    permission: { type: 'string' },
                    readOnly: { type: 'boolean' },
                    inputSchema: { type: 'object' },
                  },
                },
              },
            },
          }),
        },
      },
    },
  },
  '/api/mixing/agents/connection': {
    get: {
      tags: ['Mixing agents'],
      summary: 'How an agent connects',
      description:
        'The MCP endpoint, the agent token and the stdio bridge command, for Settings › Connect an agent. Needs `mixing.setup`.',
      security,
      responses: {
        '200': {
          description: 'The connection',
          content: json({ type: 'object', properties: { data: connection } }),
        },
      },
    },
  },
  '/api/mixing/agents/token': {
    post: {
      tags: ['Mixing agents'],
      summary: 'A new agent token',
      description:
        'Replaces the agent token: agents set up with the old one must be set up again. Needs `mixing.setup`.',
      security,
      responses: {
        '200': {
          description: 'The connection with the new token',
          content: json({ type: 'object', properties: { data: connection } }),
        },
      },
    },
  },
}

/** Every tool's REST twin. Hundreds of schemas: done in short turns. */
export async function describeMixingTools(): Promise<Record<string, object>> {
  const turns = takeTurns()
  const paths: Record<string, object> = {}
  for (const tool of await loadMixingTools()) {
    const [path, operations] = toolPath(tool)
    paths[path] = operations
    await turns.give()
  }
  return paths
}
